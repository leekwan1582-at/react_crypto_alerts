const test = require("node:test");
const assert = require("node:assert/strict");
const indicatorService = require("../services/indicatorService");
const strategyService = require("../services/strategyService");

function makeCandles(count = 60) {
  const candles = [];
  for (let i = 0; i < count; i++) {
    const base = 100 + Math.sin(i / 4) * 10 + i * 0.5;
    candles.push({
      candle_time: new Date(Date.UTC(2025, 0, 1 + i)).toISOString(),
      open: base - 0.5,
      high: base + 1.5,
      low: base - 1.5,
      close: base,
      volume: 1000 + i * 10,
    });
  }
  return candles;
}

test("TA-Lib Generic Integration & CUSTOM_RULE_DSL Whitelist", async (t) => {
  await t.test("listTalibIndicators exposes 150+ TA-Lib indicators", () => {
    const list = indicatorService.listTalibIndicators();
    assert.ok(list.length >= 150, `Expected >=150 indicators, got ${list.length}`);
    assert.ok(list.includes("MOM"));
    assert.ok(list.includes("ROC"));
    assert.ok(list.includes("ULTOSC"));
    assert.ok(list.includes("ADX"));
  });

  await t.test("calculateTalibIndicator aligns begIndex nulls to candles.length", () => {
    const candles = makeCandles(60);
    const mom = indicatorService.calculateTalibIndicator("MOM", candles, [10]);
    assert.equal(mom.length, candles.length);
    assert.equal(mom[0], null);
    assert.equal(mom[9], null);
    assert.equal(typeof mom[10], "number");

    const ultosc = indicatorService.calculateTalibIndicator("ULTOSC", candles, [7, 14, 28]);
    assert.equal(ultosc.length, candles.length);
    assert.equal(ultosc[0], null);
    assert.equal(typeof ultosc[59], "number");
  });

  await t.test("strategyService validates parameterized TA-Lib rules and rejects unsafe tokens", () => {
    const valid = strategyService.validateStrategyPayload({
      name: "TA-Lib Momentum",
      strategy_code: "CUSTOM_RULE_DSL",
      timeframe: "4h",
      params: {
        entry_rule: "mom(10) > 0 && ultosc(7, 14, 28) < 30",
        exit_rule: "rsi(14) > 70 || close < ema(50)",
      },
    });
    assert.equal(valid.valid, true, valid.errors.join("; "));

    const invalidFn = strategyService.validateStrategyPayload({
      name: "Bad Fn",
      strategy_code: "CUSTOM_RULE_DSL",
      timeframe: "4h",
      params: {
        entry_rule: "not_a_real_indicator(10) > 0",
        exit_rule: "rsi > 70",
      },
    });
    assert.equal(invalidFn.valid, false);
  });
});
