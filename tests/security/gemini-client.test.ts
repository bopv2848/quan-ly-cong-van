import assert from "node:assert/strict";
import test from "node:test";
import {
  buildGeminiGenerationConfig,
  callGeminiJson,
  DEFAULT_GEMINI_MODELS,
  extractGeminiResponseText,
  GeminiApiError,
  getCandidateModels,
  isGemini4Model,
} from "@/features/ai-assistant/geminiClient";
import {
  deleteGeminiUploadedFile,
  uploadBufferToGeminiFilesApi,
} from "@/features/ai-assistant/geminiFilesClient";
import {
  INCOMING_EXTRACTION_RESPONSE_SCHEMA,
  OUTGOING_REVIEW_RESPONSE_SCHEMA,
} from "@/features/ai-assistant/geminiSchemas";

test("isGemini4Model nhận diện đúng dòng Gemini 4 và phân biệt với Gemini 3.x", () => {
  assert.equal(isGemini4Model("gemini-4-hydrogen"), true);
  assert.equal(isGemini4Model("gemini-4-argon"), true);
  assert.equal(isGemini4Model("GEMINI-4-NEON"), true);
  assert.equal(isGemini4Model("gemini-3.8-flash"), false);
  assert.equal(isGemini4Model("gemini-3.5-flash-lite"), false);
});

test("buildGeminiGenerationConfig gửi thinkingLevel, responseSchema cho Gemini 4 & 3.8 Flash và giữ temperature cho 3.5 Flash-Lite", () => {
  const g4Config = buildGeminiGenerationConfig(
    "gemini-4-hydrogen",
    "medium",
    INCOMING_EXTRACTION_RESPONSE_SCHEMA
  );
  assert.deepEqual(g4Config, {
    responseMimeType: "application/json",
    thinkingConfig: { thinkingLevel: "medium" },
    responseSchema: INCOMING_EXTRACTION_RESPONSE_SCHEMA,
  });
  assert.equal("temperature" in g4Config, false);

  const g38Config = buildGeminiGenerationConfig(
    "gemini-3.8-flash",
    "low",
    OUTGOING_REVIEW_RESPONSE_SCHEMA
  );
  assert.deepEqual(g38Config, {
    responseMimeType: "application/json",
    thinkingConfig: { thinkingLevel: "low" },
    responseSchema: OUTGOING_REVIEW_RESPONSE_SCHEMA,
  });
  assert.equal("temperature" in g38Config, false);

  const g35Config = buildGeminiGenerationConfig(
    "gemini-3.5-flash-lite",
    "low",
    OUTGOING_REVIEW_RESPONSE_SCHEMA
  );
  assert.deepEqual(g35Config, {
    responseMimeType: "application/json",
    temperature: 0.1,
    responseSchema: OUTGOING_REVIEW_RESPONSE_SCHEMA,
  });
  assert.equal("thinkingConfig" in g35Config, false);
});

test("extractGeminiResponseText lọc bỏ khối suy luận thought: true và chỉ lấy JSON kết quả", () => {
  const text = extractGeminiResponseText({
    candidates: [
      {
        content: {
          parts: [
            { text: "Đang phân tích văn bản công văn đến...", thought: true },
            { text: '{"summary":"Tổ chức Bình dân học vụ số"}' },
          ],
        },
      },
    ],
  });

  assert.equal(text, '{"summary":"Tổ chức Bình dân học vụ số"}');
});

test("getCandidateModels chỉ hạ cấp xuống model nhanh hơn khi chọn model trong chuỗi mặc định", () => {
  assert.deepEqual(getCandidateModels(""), [...DEFAULT_GEMINI_MODELS]);
  assert.deepEqual(getCandidateModels("gemini-3.8-flash"), [
    "gemini-3.8-flash",
    "gemini-3.5-flash-lite",
  ]);
  assert.deepEqual(getCandidateModels("gemini-3.5-flash-lite"), [
    "gemini-3.5-flash-lite",
  ]);
  assert.deepEqual(getCandidateModels("gemini-4-argon"), [
    "gemini-4-argon",
    "gemini-4-hydrogen",
    "gemini-3.8-flash",
    "gemini-3.5-flash-lite",
  ]);
});

test("callGeminiJson tự động fallback sang gemini-3.8-flash khi gemini-4-hydrogen bị 429", async () => {
  const originalFetch = globalThis.fetch;
  const calledUrls: string[] = [];
  const calledBodies: Array<Record<string, unknown>> = [];

  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input.toString();
    calledUrls.push(url);
    calledBodies.push(JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>);

    if (url.includes("gemini-4-hydrogen")) {
      return new Response("RESOURCE_EXHAUSTED", { status: 429 });
    }

    return new Response(
      JSON.stringify({
        candidates: [
          {
            content: {
              parts: [
                { text: "Suy luận nội bộ...", thought: true },
                { text: '```json\n{"ok":true,"source":"fallback"}\n```' },
              ],
            },
          },
        ],
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  }) as typeof fetch;

  try {
    const result = await callGeminiJson({
      apiKey: "test-key",
      systemPrompt: "Trả về JSON.",
      parts: [{ text: "Xin chào" }],
      timeoutMs: 5_000,
      thinkingLevel: "medium",
      responseSchema: OUTGOING_REVIEW_RESPONSE_SCHEMA,
      customModel: "",
    });

    assert.equal(result.model, "gemini-3.8-flash");
    assert.deepEqual(result.fallbackFrom, {
      model: "gemini-4-hydrogen",
      reason: "RATE_LIMIT",
    });
    assert.deepEqual(result.data, { ok: true, source: "fallback" });
    assert.equal(calledUrls.length, 2);
    assert.match(calledUrls[0], /gemini-4-hydrogen:generateContent$/);
    assert.match(calledUrls[1], /gemini-3\.8-flash:generateContent$/);

    const firstGenConfig = calledBodies[0].generationConfig as Record<string, unknown>;
    assert.deepEqual(firstGenConfig, {
      responseMimeType: "application/json",
      thinkingConfig: { thinkingLevel: "medium" },
      responseSchema: OUTGOING_REVIEW_RESPONSE_SCHEMA,
    });

    const fallbackGenConfig = calledBodies[1].generationConfig as Record<string, unknown>;
    assert.deepEqual(fallbackGenConfig, {
      responseMimeType: "application/json",
      thinkingConfig: { thinkingLevel: "low" },
      responseSchema: OUTGOING_REVIEW_RESPONSE_SCHEMA,
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("callGeminiJson tự động fallback sang model nhanh hơn khi model ưu tiên gặp Timeout", async () => {
  const originalFetch = globalThis.fetch;
  const calledUrls: string[] = [];

  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = typeof input === "string" ? input : input.toString();
    calledUrls.push(url);

    if (url.includes("gemini-4-hydrogen")) {
      const timeoutErr = new Error("The operation timed out");
      timeoutErr.name = "TimeoutError";
      throw timeoutErr;
    }

    return new Response(
      JSON.stringify({
        candidates: [
          {
            content: {
              parts: [{ text: '{"findings":[]}' }],
            },
          },
        ],
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  }) as typeof fetch;

  try {
    const result = await callGeminiJson({
      apiKey: "test-key",
      systemPrompt: "Trả về JSON.",
      parts: [{ text: "Rà soát" }],
      timeoutMs: 15_000,
      totalBudgetMs: 40_000,
      customModel: "",
    });

    assert.equal(result.model, "gemini-3.8-flash");
    assert.deepEqual(result.fallbackFrom, {
      model: "gemini-4-hydrogen",
      reason: "TIMEOUT",
    });
    assert.deepEqual(result.data, { findings: [] });
    assert.equal(calledUrls.length, 2);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("callGeminiJson không fallback khi gặp lỗi xác thực 401", async () => {
  const originalFetch = globalThis.fetch;
  let attempts = 0;

  globalThis.fetch = (async () => {
    attempts += 1;
    return new Response("API key invalid", { status: 401 });
  }) as typeof fetch;

  try {
    await assert.rejects(
      () =>
        callGeminiJson({
          apiKey: "bad-key",
          systemPrompt: "Test",
          parts: [{ text: "Ping" }],
          timeoutMs: 5_000,
          customModel: "",
        }),
      (err: unknown) => err instanceof GeminiApiError && err.status === 401
    );
    assert.equal(attempts, 1);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("Gemini Files API tải tệp theo giao thức resumable dùng header x-goog-api-key và xóa tệp tạm sau đó", async () => {
  const originalFetch = globalThis.fetch;
  const calls: Array<{ url: string; method: string; headers: Record<string, string> }> = [];

  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input.toString();
    const method = init?.method ?? "GET";
    const headers = (init?.headers ?? {}) as Record<string, string>;
    calls.push({ url, method, headers });

    if (url.includes("/upload/v1beta/files")) {
      return new Response(null, {
        status: 200,
        headers: {
          "x-goog-upload-url": "https://generativelanguage.googleapis.com/upload/session/123",
        },
      });
    }

    if (url.includes("/upload/session/123")) {
      return new Response(
        JSON.stringify({
          file: {
            name: "files/temp-doc-999",
            uri: "https://generativelanguage.googleapis.com/v1beta/files/temp-doc-999",
            mimeType: "application/pdf",
            state: "ACTIVE",
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }

    if (method === "DELETE" && url.endsWith("/v1beta/files/temp-doc-999")) {
      return new Response("{}", { status: 200 });
    }

    return new Response("Unexpected request", { status: 500 });
  }) as typeof fetch;

  try {
    const uploaded = await uploadBufferToGeminiFilesApi({
      apiKey: "secret-test-key",
      buffer: Buffer.from("%PDF-1.7 mock content"),
      mimeType: "application/pdf",
      displayName: "ke-hoach-lon.pdf",
    });

    assert.equal(uploaded.name, "files/temp-doc-999");
    assert.equal(
      uploaded.uri,
      "https://generativelanguage.googleapis.com/v1beta/files/temp-doc-999"
    );
    assert.equal(calls[0].headers["x-goog-api-key"], "secret-test-key");
    assert.equal(calls[0].url.includes("secret-test-key"), false);

    await deleteGeminiUploadedFile({
      apiKey: "secret-test-key",
      fileName: uploaded.name,
    });

    assert.equal(calls.length, 3);
    assert.equal(calls[2].method, "DELETE");
    assert.equal(calls[2].headers["x-goog-api-key"], "secret-test-key");
  } finally {
    globalThis.fetch = originalFetch;
  }
});
