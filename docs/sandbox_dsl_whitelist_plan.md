# Implementation Plan: Sandboxed Indicator Execution, `CUSTOM_RULE_DSL`, and Whitelist

**Status:** Draft  
**Target Modules:** `server/services/indicatorService.js`, `server/services/strategyService.js`, `server/services/backtestService.js`, `server/services/sandboxRunner.js`

---

## 1. Objective
Enable dynamic indicators (`MOM`, `ROC`, `ROCP`, `ROCR`, `ROCR100`, `TRIX`, `ULTOSC`) and optional user/AI-defined custom indicator formulas to be evaluated safely inside `CUSTOM_RULE_DSL` using a **3-layer defense**:
1. **Whitelist & Static Validator**
2. **`CUSTOM_RULE_DSL` Declarative Engine**
3. **Isolated `worker_threads` + `vm` Sandbox**

---

## 2. Layer 1: Whitelist & Static Validator (`server/services/strategyService.js`)
- Maintain an explicit `ALLOWED_INDICATORS` whitelist:
  - Built-in: `rsi`, `ema`, `sma`, `bb_upper`, `bb_lower`, `close`, `volume`
  - Extended: `mom`, `roc`, `rocp`, `rocr`, `rocr100`, `trix`, `ultosc`
- Maintain `ALLOWED_OPERATORS`: `<`, `<=`, `>`, `>=`, `&&`, `||`, `(`, `)`.
- Validate `entry_rule` / `exit_rule` (`buy_rule` / `sell_rule`) by tokenizing the expression and rejecting:
  - Any identifier not in `ALLOWED_INDICATORS` (or registered custom indicator name).
  - Any property access (`.`), assignment (`=`), or disallowed characters.

---

## 3. Layer 2: `CUSTOM_RULE_DSL` Parameterized Engine (`server/services/indicatorService.js` & `backtestService.js`)
- **Indicator Formulas (`indicatorService.js`)**:
  - Implement pure-JS, zero-dependency functions: `calculateMOM`, `calculateROC`, `calculateROCP`, `calculateROCR`, `calculateROCR100`, `calculateTRIX`, `calculateULTOSC`.
- **Parameterized Token Parser (`backtestService.js`)**:
  - Parse function-style indicator tokens in `CUSTOM_RULE_DSL`, e.g. `mom(10) > 0`, `roc(12) > 2`, `ultosc(7, 14, 28) < 30`.
  - Precompute the requested indicator series once per backtest run and bind them into the per-candle `env` object for `evaluateCustomRuleDSL`.

---

## 4. Layer 3: Isolated Sandbox (`server/services/sandboxRunner.js`)
- **Purpose**: Safely execute custom JS indicator formulas (if provided) without risking RCE or DoS.
- **Isolation**:
  - Spawn a short-lived `worker_threads` Worker with `resourceLimits: { maxOldGenerationSizeMb: 32 }`.
  - Inside the worker, execute the formula inside `vm.createContext(Object.create(null))` with **no** access to `process`, `require`, `fs`, `fetch`, or `globalThis`.
- **Timeout & Output Validation**:
  - Enforce a strict execution timeout (e.g. `100ms`), terminating the worker on timeout.
  - Validate that the returned value is a numeric array matching `candles.length` (coercing non-finite values to `null`).
  - Pass the resulting series into `CUSTOM_RULE_DSL`'s `env` map.

---

## 5. Verification Plan
- **Unit Tests (`server/test/sandbox_dsl_whitelist.test.js`)**:
  - Whitelist accepts valid `mom(10) > 0 && ultosc(7, 14, 28) < 30` and rejects `process.exit(1)` or unknown identifiers.
  - `indicatorService` returns accurate series for `MOM`, `ROC`, `ROCP`, `ROCR`, `ROCR100`, `TRIX`, `ULTOSC`.
  - `sandboxRunner` computes a custom formula, blocks `process`/`require` access, and terminates on infinite loops within `100ms`.
