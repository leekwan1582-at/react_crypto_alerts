/**
 * @file Strategy AI Agent Loop
 * @description Implements AI prompt construction, LLM invocation, tool-calling
 * loop, deadline enforcement, and trace/timing collection for `/api/strategy/ai-assist`.
 * @module services/strategyAgentLoop
 */

const { callLLM } = require("./llmClient");
const { OPENAI_TOOLS, executeTool } = require("./strategyAgentTools");

class DeadlineExceededError extends Error {
  constructor(timeoutS) {
    super(`Agent exceeded deadline of ${timeoutS}s.`);
    this.name = "DeadlineExceededError";
    this.status = 504;
  }
}

function buildSystemPrompt(snapshotIso) {
  return [
    "You are the Gunbot Quant Strategy Assistant for StratLab AI.",
    `Snapshot Time: ${snapshotIso}`,
    "Your job is to help traders inspect their saved strategies, explore the Gunbot Quant strategy catalog, and draft valid strategy presets.",
    "Guardrails:",
    "- Always use `list_strategy_catalog` to verify valid `strategy_code` values and parameter names before proposing a preset.",
    "- Use `list_talib_indicators` to discover available TA-Lib indicators and their exact parameters when drafting `CUSTOM_RULE_DSL` rules.",
    "- You can use `run_quick_backtest` to test a drafted strategy on historical data and tune parameters before calling `validate_strategy_draft`.",
    "- Always call `validate_strategy_draft` to validate any proposed strategy preset before presenting it as ready.",
    "- For `CUSTOM_RULE_DSL`, `buy_rule` and `sell_rule` must be non-empty strings <= 255 chars using flat identifiers (`close`, `open`, `high`, `low`, `volume`, `rsi`, `ema20`, `ema50`, `sma50`, `sma200`, `bb_upper`, `bb_middle`, `bb_lower`, `macd_hist`, `atr`) or any TA-Lib function `name(period)` (e.g. `rsi(14) < 30 && close > ema(200)`, `mom(10) > 0 && ultosc(7,14,28) < 30`).",
    "- You can use `create_alert_draft` to prepare a live price alert for the user to review.",
    "- Never invent saved strategy IDs or fabricate backtest performance numbers.",
    "- Keep your final answer concise and actionable.",
  ].join("\n");
}

/**
 * Runs the strategy AI agent loop.
 *
 * @param {object} params
 * @param {number} params.userId
 * @param {string} params.prompt
 * @param {object|null} [params.currentStrategy]
 * @param {number} [params.maxSteps=6]
 * @param {number} [params.timeoutS=30]
 * @param {Function} [params.llmClientOverride]
 * @param {Function} [params.toolExecutorOverride]
 */
async function runStrategyAgent({
  userId,
  prompt,
  history = [],
  currentStrategy = null,
  maxSteps = 6,
  timeoutS = 30,
  llmClientOverride,
  toolExecutorOverride,
}) {
  const invokeLLM = llmClientOverride || callLLM;
  const invokeTool = toolExecutorOverride || executeTool;

  const clampedMaxSteps = Math.min(Math.max(Number(maxSteps) || 6, 1), 10);
  const clampedTimeoutS = Math.min(Math.max(Number(timeoutS) || 30, 10), 120);

  const userContent = currentStrategy
    ? `${prompt}\n\n[Currently Selected Strategy Context]\n${JSON.stringify(currentStrategy)}`
    : prompt;

  const sanitizedHistory = Array.isArray(history)
    ? history
        .filter(
          (m) =>
            m &&
            (m.role === "user" || m.role === "assistant") &&
            typeof m.content === "string" &&
            m.content.trim().length > 0
        )
        .slice(-10)
        .map((m) => ({ role: m.role, content: m.content }))
    : [];

  const messages = [
    { role: "system", content: buildSystemPrompt(new Date().toISOString()) },
    ...sanitizedHistory,
    { role: "user", content: userContent },
  ];

  const totalStart = Date.now();
  let totalLlmMs = 0;
  let totalToolMs = 0;
  let validationErrors = 0;
  const trace = [];
  let draftStrategy = null;
  let draftAlert = null;
  let usedModel = null;
  let usedProvider = null;

  const controller = new AbortController();
  let deadlineExceeded = false;
  const timer = setTimeout(() => {
    deadlineExceeded = true;
    controller.abort();
  }, clampedTimeoutS * 1000);

  try {
    let step = 1;
    while (true) {
      if (deadlineExceeded || controller.signal.aborted) {
        throw new DeadlineExceededError(clampedTimeoutS);
      }

      if (step > clampedMaxSteps) {
        return {
          answer:
            "Reached maximum step limit before completing the task. Review the trace below for partial progress.",
          draftStrategy,
          trace: {
            steps: trace,
            validation_errors: validationErrors,
          },
          timings: {
            total_ms: Date.now() - totalStart,
            llm_ms: totalLlmMs,
            tool_ms: totalToolMs,
          },
        };
      }

      let llmResult;
      try {
        llmResult = await invokeLLM(messages, OPENAI_TOOLS, {
          signal: controller.signal,
          temperature: 0.1,
        });
      } catch (err) {
        if (deadlineExceeded || err.name === "AbortError") {
          throw new DeadlineExceededError(clampedTimeoutS);
        }
        throw err;
      }

      totalLlmMs += llmResult.llm_ms || 0;
      usedModel = llmResult.model || usedModel;
      usedProvider = llmResult.provider || usedProvider;
      const assistantMessage = llmResult.message;
      messages.push(assistantMessage);

      const toolCalls = Array.isArray(assistantMessage.tool_calls)
        ? assistantMessage.tool_calls
        : [];

      if (toolCalls.length === 0) {
        return {
          answer: assistantMessage.content || "No response generated.",
          model: usedModel,
          provider: usedProvider,
          draftStrategy,
          draftAlert,
          trace: {
            steps: trace,
            validation_errors: validationErrors,
          },
          timings: {
            total_ms: Date.now() - totalStart,
            llm_ms: totalLlmMs,
            tool_ms: totalToolMs,
          },
        };
      }

      const stepTools = [];
      for (const tc of toolCalls) {
        const fnName = tc?.function?.name || "unknown_tool";
        const rawArgs = tc?.function?.arguments ?? "{}";
        let parsedArgs = null;
        let validationError = false;

        try {
          parsedArgs =
            typeof rawArgs === "string" ? JSON.parse(rawArgs) : rawArgs;
        } catch {
          validationError = true;
          validationErrors += 1;
        }

        let toolPayload;
        const toolStart = Date.now();

        if (validationError) {
          toolPayload = {
            ok: false,
            error: "Invalid JSON arguments provided for tool call.",
          };
        } else {
          try {
            const execRes = await invokeTool(fnName, parsedArgs, {
              userId,
              signal: controller.signal,
            });
            if (execRes?.draftStrategy) {
              draftStrategy = execRes.draftStrategy;
            }
            if (execRes?.draftAlert) {
              draftAlert = execRes.draftAlert;
            }
            toolPayload = execRes;
          } catch (err) {
            if (deadlineExceeded || err.name === "AbortError") {
              throw new DeadlineExceededError(clampedTimeoutS);
            }
            toolPayload = {
              ok: false,
              error: err.message || "Tool execution failed.",
            };
          }
        }

        const toolMs = Date.now() - toolStart;
        totalToolMs += toolMs;

        stepTools.push({
          name: fnName,
          args: parsedArgs,
          validation_error: validationError,
          ok: Boolean(toolPayload?.ok),
          tool_ms: toolMs,
        });

        messages.push({
          role: "tool",
          tool_call_id: tc.id || `${fnName}_${step}`,
          content: JSON.stringify(toolPayload),
        });
      }

      trace.push({
        step,
        llm_ms: llmResult.llm_ms || 0,
        tools: stepTools,
      });

      step += 1;
    }
  } finally {
    clearTimeout(timer);
  }
}

module.exports = {
  runStrategyAgent,
  DeadlineExceededError,
};
