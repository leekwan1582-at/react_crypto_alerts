const test = require("node:test");
const assert = require("node:assert/strict");
const {
  runStrategyAgent,
  DeadlineExceededError,
} = require("../services/strategyAgentLoop");
const { executeTool } = require("../services/strategyAgentTools");

test("runStrategyAgent returns direct answer when no tool_calls are present", async () => {
  const result = await runStrategyAgent({
    userId: 1,
    prompt: "What is a SuperTrend strategy?",
    llmClientOverride: async () => ({
      message: { role: "assistant", content: "SuperTrend follows trend direction." },
      llm_ms: 12,
      provider: "gemini",
    }),
  });

  assert.equal(result.answer, "SuperTrend follows trend direction.");
  assert.equal(result.trace.steps.length, 0);
  assert.equal(result.trace.validation_errors, 0);
  assert.equal(result.timings.llm_ms, 12);
});

test("runStrategyAgent executes tool-calling loop and returns draftStrategy", async () => {
  let callCount = 0;
  const result = await runStrategyAgent({
    userId: 1,
    prompt: "Create a 4h SuperTrend strategy",
    llmClientOverride: async () => {
      callCount += 1;
      if (callCount === 1) {
        return {
          message: {
            role: "assistant",
            content: null,
            tool_calls: [
              {
                id: "tc_1",
                type: "function",
                function: {
                  name: "validate_strategy_draft",
                  arguments: JSON.stringify({
                    name: "BTC SuperTrend 4H",
                    strategy_code: "SUPERTREND_150_EMA",
                    timeframe: "4h",
                    params: { atr_period: 10 },
                  }),
                },
              },
            ],
          },
          llm_ms: 20,
        };
      }
      return {
        message: { role: "assistant", content: "Draft validated and ready." },
        llm_ms: 15,
      };
    },
    toolExecutorOverride: async (name, args) => ({
      ok: true,
      data: { valid: true, cleaned: args },
      draftStrategy: args,
    }),
  });

  assert.equal(result.answer, "Draft validated and ready.");
  assert.equal(result.draftStrategy.name, "BTC SuperTrend 4H");
  assert.equal(result.trace.steps.length, 1);
  assert.equal(result.trace.steps[0].tools[0].name, "validate_strategy_draft");
  assert.equal(result.trace.steps[0].tools[0].ok, true);
});

test("runStrategyAgent records validation_errors on invalid JSON tool arguments", async () => {
  let callCount = 0;
  const result = await runStrategyAgent({
    userId: 1,
    prompt: "Test invalid JSON",
    llmClientOverride: async () => {
      callCount += 1;
      if (callCount === 1) {
        return {
          message: {
            role: "assistant",
            tool_calls: [
              {
                id: "tc_bad",
                type: "function",
                function: {
                  name: "list_strategy_catalog",
                  arguments: "{bad-json",
                },
              },
            ],
          },
          llm_ms: 10,
        };
      }
      return {
        message: { role: "assistant", content: "Recovered." },
        llm_ms: 10,
      };
    },
  });

  assert.equal(result.trace.validation_errors, 1);
  assert.equal(result.trace.steps[0].tools[0].validation_error, true);
  assert.equal(result.trace.steps[0].tools[0].ok, false);
});

test("runStrategyAgent stops at maxSteps", async () => {
  const result = await runStrategyAgent({
    userId: 1,
    prompt: "Loop forever",
    maxSteps: 1,
    llmClientOverride: async () => ({
      message: {
        role: "assistant",
        tool_calls: [
          {
            id: "tc_loop",
            type: "function",
            function: { name: "list_strategy_catalog", arguments: "{}" },
          },
        ],
      },
      llm_ms: 5,
    }),
    toolExecutorOverride: async () => ({ ok: true, data: {} }),
  });

  assert.match(result.answer, /maximum step limit/i);
  assert.equal(result.trace.steps.length, 1);
});

test("runStrategyAgent throws DeadlineExceededError when aborted", async () => {
  await assert.rejects(
    () =>
      runStrategyAgent({
        userId: 1,
        prompt: "Slow call",
        timeoutS: 10,
        llmClientOverride: async (_msgs, _tools, { signal }) => {
          const err = new Error("Aborted");
          err.name = "AbortError";
          if (signal) throw err;
        },
      }),
    DeadlineExceededError
  );
});

test("executeTool validate_strategy_draft appends -AI suffix and merges defaultParams", async () => {
  const res = await executeTool(
    "validate_strategy_draft",
    {
      name: "BTC SuperTrend Conservative",
      strategy_code: "SUPERTREND_150_EMA",
      timeframe: "4h",
      params: {},
    },
    { userId: 1 }
  );

  assert.equal(res.ok, true);
  assert.equal(res.draftStrategy.name, "BTC SuperTrend Conservative-AI");
  assert.ok(res.draftStrategy.params.atr_period !== undefined);
});

test("executeTool create_alert_draft validates and returns draftAlert", async () => {
  const res = await executeTool(
    "create_alert_draft",
    {
      symbol: "btc/usdt",
      condition: "above",
      target_price: 95000,
      note: "Breakout level",
    },
    { userId: 1 }
  );

  assert.equal(res.ok, true);
  assert.deepEqual(res.draftAlert, {
    symbol: "BTC/USDT",
    condition: "ABOVE",
    target_price: 95000,
    note: "Breakout level",
  });
});
