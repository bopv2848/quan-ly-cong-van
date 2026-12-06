import {
  isGemini38FlashModelId,
  isGemini4ModelId,
} from "@/constants/aiModels";

export type GeminiThinkingLevel = "low" | "medium" | "high" | "xhigh";

export type GeminiFallbackReason = "TIMEOUT" | "RATE_LIMIT" | "UNAVAILABLE";

export interface GeminiJsonCallResult {
  data: unknown;
  model: string;
  fallbackFrom?: {
    model: string;
    reason: GeminiFallbackReason;
  };
}

interface GeminiResponsePart {
  text?: string;
  thought?: boolean;
}

interface GeminiApiResponsePayload {
  candidates?: Array<{
    content?: {
      parts?: GeminiResponsePart[];
    };
  }>;
}

export const DEFAULT_GEMINI_MODELS = [
  "gemini-4-hydrogen",
  "gemini-3.8-flash",
  "gemini-3.5-flash-lite",
] as const;

const FALLBACK_HTTP_STATUSES = new Set([404, 429, 503]);
const MIN_FALLBACK_REMAINING_MS = 8_000;
const FALLBACK_INTERMEDIATE_TIMEOUT_MS = 15_000;
const FALLBACK_FINAL_TIMEOUT_MS = 20_000;

export class GeminiApiError extends Error {
  status?: number;
  isTimeout: boolean;

  constructor(message: string, options?: { status?: number; isTimeout?: boolean }) {
    super(message);
    this.name = "GeminiApiError";
    this.status = options?.status;
    this.isTimeout = Boolean(options?.isTimeout);
  }
}

export function stripJsonCodeFence(rawText: string): string {
  const trimmed = rawText.trim();
  const fencedMatch = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fencedMatch ? fencedMatch[1].trim() : trimmed;
}

export function isGemini4Model(model: string): boolean {
  return isGemini4ModelId(model);
}

export function isGemini38FlashModel(model: string): boolean {
  return isGemini38FlashModelId(model);
}

export function buildGeminiGenerationConfig(
  model: string,
  thinkingLevel: GeminiThinkingLevel = "medium",
  responseSchema?: Record<string, unknown>
): Record<string, unknown> {
  const baseConfig: Record<string, unknown> = isGemini4Model(model)
    ? {
        responseMimeType: "application/json",
        thinkingConfig: {
          thinkingLevel,
        },
      }
    : isGemini38FlashModel(model)
      ? {
          responseMimeType: "application/json",
          thinkingConfig: {
            thinkingLevel: thinkingLevel === "xhigh" ? "high" : thinkingLevel,
          },
        }
      : {
          responseMimeType: "application/json",
          temperature: 0.1,
        };

  if (responseSchema) {
    baseConfig.responseSchema = responseSchema;
  }

  return baseConfig;
}

export function extractGeminiResponseText(
  payload: GeminiApiResponsePayload
): string | null {
  const parts = payload.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts) || parts.length === 0) {
    return null;
  }

  const outputTexts = parts
    .filter(
      (part) =>
        !part.thought &&
        typeof part.text === "string" &&
        part.text.trim().length > 0
    )
    .map((part) => part.text as string);

  if (outputTexts.length === 0) {
    return null;
  }

  return outputTexts.join("\n").trim();
}

export function getCandidateModels(customModel?: string): string[] {
  const resolvedCustom = (customModel ?? process.env.GEMINI_MODEL)?.trim();
  if (!resolvedCustom) {
    return [...DEFAULT_GEMINI_MODELS];
  }
  const existingIdx = DEFAULT_GEMINI_MODELS.indexOf(
    resolvedCustom as (typeof DEFAULT_GEMINI_MODELS)[number]
  );
  if (existingIdx >= 0) {
    return DEFAULT_GEMINI_MODELS.slice(existingIdx);
  }
  return Array.from(new Set([resolvedCustom, ...DEFAULT_GEMINI_MODELS]));
}

function classifyFallbackReason(err: GeminiApiError): GeminiFallbackReason | null {
  if (err.isTimeout) return "TIMEOUT";
  if (err.status === 429) return "RATE_LIMIT";
  if (err.status !== undefined && FALLBACK_HTTP_STATUSES.has(err.status)) {
    return "UNAVAILABLE";
  }
  return null;
}

async function callSingleGeminiModel(params: {
  model: string;
  apiKey: string;
  systemPrompt: string;
  parts: Array<Record<string, unknown>>;
  timeoutMs: number;
  thinkingLevel?: GeminiThinkingLevel;
  responseSchema?: Record<string, unknown>;
}): Promise<{ data: unknown; model: string }> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    params.model
  )}:generateContent`;

  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": params.apiKey,
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: params.systemPrompt }] },
        contents: [{ role: "user", parts: params.parts }],
        generationConfig: buildGeminiGenerationConfig(
          params.model,
          params.thinkingLevel,
          params.responseSchema
        ),
      }),
      signal: AbortSignal.timeout(params.timeoutMs),
    });
  } catch (err) {
    const isTimeout =
      err instanceof Error &&
      (err.name === "TimeoutError" || err.name === "AbortError");
    throw new GeminiApiError(
      isTimeout
        ? `Yêu cầu Gemini (${params.model}) vượt quá thời gian chờ (${Math.round(params.timeoutMs / 1000)}s).`
        : err instanceof Error
          ? err.message
          : "Không thể kết nối tới máy chủ Gemini.",
      { isTimeout }
    );
  }

  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    throw new GeminiApiError(
      `Gemini API (${params.model}) lỗi HTTP ${response.status}: ${errText.slice(0, 200)}`,
      { status: response.status }
    );
  }

  const json = (await response.json()) as GeminiApiResponsePayload;
  const rawText = extractGeminiResponseText(json);
  if (!rawText) {
    throw new GeminiApiError(
      `Gemini (${params.model}) không trả về nội dung JSON hợp lệ.`
    );
  }

  return {
    data: JSON.parse(stripJsonCodeFence(rawText)),
    model: params.model,
  };
}

export async function callGeminiJson(params: {
  apiKey: string;
  systemPrompt: string;
  parts: Array<Record<string, unknown>>;
  timeoutMs: number;
  totalBudgetMs?: number;
  thinkingLevel?: GeminiThinkingLevel;
  responseSchema?: Record<string, unknown>;
  customModel?: string;
}): Promise<GeminiJsonCallResult> {
  const models = getCandidateModels(params.customModel);
  const totalBudgetMs =
    params.totalBudgetMs ?? Math.max(params.timeoutMs + 25_000, params.timeoutMs);
  const deadlineAt = Date.now() + totalBudgetMs;

  let lastError: unknown;
  let firstFallback:
    | { model: string; reason: GeminiFallbackReason }
    | undefined;

  for (let i = 0; i < models.length; i += 1) {
    const model = models[i];
    const remainingMs = deadlineAt - Date.now();
    if (i > 0 && remainingMs < MIN_FALLBACK_REMAINING_MS) {
      break;
    }

    const isLastModel = i === models.length - 1;
    const attemptTimeoutMs =
      i === 0
        ? Math.min(params.timeoutMs, Math.max(remainingMs, 1_000))
        : Math.min(
            isLastModel
              ? FALLBACK_FINAL_TIMEOUT_MS
              : FALLBACK_INTERMEDIATE_TIMEOUT_MS,
            remainingMs
          );
    const attemptThinkingLevel: GeminiThinkingLevel | undefined =
      i > 0 && isGemini38FlashModel(model) ? "low" : params.thinkingLevel;

    try {
      const result = await callSingleGeminiModel({
        model,
        apiKey: params.apiKey,
        systemPrompt: params.systemPrompt,
        parts: params.parts,
        timeoutMs: attemptTimeoutMs,
        thinkingLevel: attemptThinkingLevel,
        responseSchema: params.responseSchema,
      });
      return firstFallback
        ? { ...result, fallbackFrom: firstFallback }
        : result;
    } catch (err) {
      lastError = err;
      if (!(err instanceof GeminiApiError)) {
        throw err;
      }

      const fallbackReason = classifyFallbackReason(err);
      const hasNextModel = i + 1 < models.length;
      const canRetryWithinBudget =
        !err.isTimeout || deadlineAt - Date.now() >= MIN_FALLBACK_REMAINING_MS;

      if (!fallbackReason || !hasNextModel || !canRetryWithinBudget) {
        throw err;
      }

      if (!firstFallback) {
        firstFallback = { model, reason: fallbackReason };
      }
      console.warn(`[Gemini model fallback] ${err.message}`);
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new GeminiApiError("Không có model Gemini khả dụng.");
}
