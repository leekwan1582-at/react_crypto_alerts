const test = require("node:test");
const assert = require("node:assert/strict");
const { validateIndicatorPayload } = require("../services/indicatorCrudService");
const { runIndicatorInSandbox } = require("../services/sandboxRunner");

test("validateIndicatorPayload accepts valid MOM formula via sandbox dry-run", async () => {
  const res = await validateIndicatorPayload({
    dsl_token: "mom",
    name: "Momentum (10)",
    description: "Close minus close N periods ago",
    formula_code: `
      const p = Number(params.period || 10);
      return candles.map((c, i) => (i >= p ? c.close - candles[i - p].close : null));
    `,
    default_params: { period: 10 },
    is_active: true,
  });

  assert.equal(res.valid, true);
  assert.equal(res.cleaned.dslToken, "mom");
});

test("validateIndicatorPayload rejects invalid dsl_token", async () => {
  const res = await validateIndicatorPayload({
    dsl_token: "123-bad!",
    name: "Bad",
    formula_code: "return candles.map(() => 1);",
  });

  assert.equal(res.valid, false);
  assert.ok(res.errors.some((e) => e.includes("dsl_token")));
});

test("runIndicatorInSandbox blocks process access and terminates infinite loops", async () => {
  await assert.rejects(
    () => runIndicatorInSandbox("return process.env;", [{ close: 1 }], {}, 100),
    /process is not defined|Sandbox/i
  );

  await assert.rejects(
    () => runIndicatorInSandbox("while(true){}", [{ close: 1 }], {}, 80),
    /timed out|Script execution timed out/i
  );
});

test("validateIndicatorPayload accepts engine='talib' without formula_code", async () => {
  const res = await validateIndicatorPayload({
    dsl_token: "rsi",
    name: "TA-Lib RSI",
    engine: "talib",
    default_params: { period: 14 },
  });

  assert.equal(res.valid, true);
  assert.equal(res.cleaned.engine, "talib");
  assert.equal(res.cleaned.formulaCode, null);
});
