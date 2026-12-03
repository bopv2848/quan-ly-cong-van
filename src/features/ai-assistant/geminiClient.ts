const DEFAULT_GEMINI_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-3.5-flash",
  "gemini-flash-latest",
];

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

function getCandidateModels(): string[] {
  const customModel = process.env.GEMINI_MODEL?.trim();
  const ordered = customModel
    ? [customModel, ...DEFAULT_GEMINI_MODELS]
    : DEFAULT_GEMINI_MODELS;
  return Array.from(new Set(ordered));
}

async function callSingleGeminiModel(params: {
  model: string;
  apiKey: string;
  systemPrompt: string;
  parts: Array<Record<string, unknown>>;
  timeoutMs: number;
}): Promise<unknown> {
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
        generationConfig: {
          responseMimeType: "application/json",
          temperature: 0.1,
        },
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

  const json = (await response.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  };
  const rawText = json.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawText) {
    throw new GeminiApiError(
      `Gemini (${params.model}) không trả về nội dung JSON hợp lệ.`
    );
  }

  return JSON.parse(stripJsonCodeFence(rawText));
}

export async function callGeminiJson(params: {
  apiKey: string;
  systemPrompt: string;
  parts: Array<Record<string, unknown>>;
  timeoutMs: number;
}): Promise<unknown> {
  const models = getCandidateModels();
  let lastError: unknown;

  for (const model of models) {
    try {
      return await callSingleGeminiModel({
        ...params,
        model,
      });
    } catch (err) {
      lastError = err;
      const shouldFallback =
        err instanceof GeminiApiError &&
        (err.status === 404 || err.status === 503);
      if (!shouldFallback) {
        throw err;
      }
      console.warn(`[Gemini model fallback] ${err.message}`);
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new GeminiApiError("Không có model Gemini khả dụng.");
}
