/**
 * @file LLM Client (`gemini` OpenAI-compatible & local `llama-server`)
 * @description Invokes either Gemini's OpenAI-compatible chat completions API
 * or a local llama-server `/v1/chat/completions` endpoint with tool-calling support.
 * @module services/llmClient
 */

const DEFAULT_GEMINI_BASE_URL =
  process.env.GEMINI_OPENAI_BASE_URL ||
  "https://generativelanguage.googleapis.com/v1beta/openai";
const DEFAULT_GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-3.1-flash-light";
const DEFAULT_LLAMA_BASE_URL =
  process.env.LLAMA_BASE_URL || "http://127.0.0.1:8080";
const DEFAULT_LLAMA_MODEL = process.env.LLAMA_MODEL || "local-model";

class LLMRequestError extends Error {
  constructor(message, status = 502, details = null) {
    super(message);
    this.name = "LLMRequestError";
    this.status = status;
    this.details = details;
  }
}

/**
 * Calls the configured LLM provider with chat messages and OpenAI-format tools.
 *
 * @param {Array<object>} messages
 * @param {Array<object>} tools
 * @param {{ signal?: AbortSignal, provider?: string, temperature?: number }} [options]
 * @returns {Promise<{ message: object, llm_ms: number, provider: string }>}
 */
async function callLLM(messages, tools = [], options = {}) {
  const provider = String(
    options.provider || process.env.LLM_PROVIDER || "gemini"
  )
    .trim()
    .toLowerCase();

  const temperature =
    typeof options.temperature === "number" ? options.temperature : 0.5;

  let url;
  const headers = { "Content-Type": "application/json" };
  let body;

  if (provider === "llama") {
    url = `${DEFAULT_LLAMA_BASE_URL.replace(/\/+$/, "")}/v1/chat/completions`;
    body = {
      model: DEFAULT_LLAMA_MODEL,
      messages,
      temperature,
      enable_thinking: false,
      ...(tools.length > 0 ? { tools, tool_choice: "auto" } : {}),
    };
  } else {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new LLMRequestError(
        "GEMINI_API_KEY is not configured on the server.",
        503
      );
    }
    url = `${DEFAULT_GEMINI_BASE_URL.replace(/\/+$/, "")}/chat/completions`;
    headers.Authorization = `Bearer ${apiKey}`;
    body = {
      model: DEFAULT_GEMINI_MODEL,
      messages,
      temperature,
      ...(tools.length > 0 ? { tools, tool_choice: "auto" } : {}),
    };
  }

  const startedAt = Date.now();
  const response = await fetch(url, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
    signal: options.signal,
  });
  const llm_ms = Date.now() - startedAt;

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  const choiceMessage = data?.choices?.[0]?.message;
  if (!response.ok || !choiceMessage) {
    const errMsg =
      data?.error?.message ||
      data?.message ||
      `LLM request failed with HTTP ${response.status}`;
    throw new LLMRequestError(errMsg, response.status || 502, data);
  }

  return {
    message: choiceMessage,
    llm_ms,
    provider,
    model: body.model,
  };
}

module.exports = {
  callLLM,
  LLMRequestError,
};
