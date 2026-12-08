# Implementation Plan: Safe Indicator Execution, `CUSTOM_RULE_DSL`, and Whitelist

**Status:** Revised Draft  
**Target Modules:** `server/services/indicatorService.js`, `server/services/strategyService.js`, `server/services/backtestService.js`, `server/services/formulaEvaluator.js`

---

## 1. Objective & Security Architecture
Enable dynamic indicators (`MOM`, `ROC`, `ROCP`, `ROCR`, `ROCR100`, `TRIX`, `ULTOSC`) and user/AI-defined custom mathematical formulas inside `CUSTOM_RULE_DSL` **without executing arbitrary JavaScript** (no `vm`, no `eval`, no `new Function()`, and no Docker/container overhead).

Defense-in-depth relies on three layers:
1. **Whitelist, Formal Grammar & Static Validator** (`strategyService.js`)
2. **Native Indicator Engine & `CUSTOM_RULE_DSL` AST Evaluator** (`indicatorService.js`, `backtestService.js`)
3. **Restricted Mathematical Formula AST Parser** (`formulaEvaluator.js`)

---

## 2. Layer 1: Whitelist, Grammar & Static Validator (`server/services/strategyService.js`)

### 2.1 Indicator Registry & Whitelist
- Maintain an explicit `ALLOWED_INDICATORS` registry:
  - **Built-in series / functions**: `rsi`, `ema`, `sma`, `bb_upper`, `bb_lower`, `close`, `open`, `high`, `low`, `volume`
  - **Extended parameterized indicators**: `mom`, `roc`, `rocp`, `rocr`, `rocr100`, `trix`, `ultosc`
- **Parameter Validation**:
  - `mom(p)`, `roc(p)`, `rocp(p)`, `rocr(p)`, `rocr100(p)`, `trix(p)`, `ema(p)`, `sma(p)`, `rsi(p)`: `p` must be a positive integer (`1 <= p <= 500`).
  - `ultosc(short, medium, long)`: all three must be positive integers (`1 <= short < medium < long <= 500`).
  - Reject zero, negative, non-integer, or missing parameters with `ERR_INVALID_PARAMETER`.

### 2.2 Formal `CUSTOM_RULE_DSL` Grammar
```text
expression     := logical_or
logical_or     := logical_and ("||" logical_and)*
logical_and    := comparison ("&&" comparison)*
comparison     := arithmetic (comparator arithmetic)?
comparator     := "<" | "<=" | ">" | ">=" | "==" | "!="
arithmetic     := term (("+" | "-") term)*
term           := factor (("*" | "/" | "%") factor)*
factor         := "!" factor | "-" factor | primary
primary        := NUMBER | IDENTIFIER | function_call | "(" expression ")"
function_call  := IDENTIFIER "(" arguments ")"
arguments      := NUMBER ("," NUMBER)*
```
- Reject any property access (`.`), assignment (`=`), brackets (`[`, `]`), or unknown identifiers with `ERR_INVALID_DSL` / `ERR_INVALID_INDICATOR`.
- Enforce complexity limits (e.g., max expression length `500` chars, max AST depth `16`, max function calls `10`) with `ERR_RESOURCE_LIMIT`.

---

## 3. Layer 2: Native Indicator Engine & Backtest Integration

### 3.1 Indicator Calculation Specifications (`server/services/indicatorService.js`)
Implement pure-JS, zero-dependency functions:
- `calculateMOM(closes, period)`: `close[i] - close[i - period]`
- `calculateROC(closes, period)`: `((close[i] / close[i - period]) - 1) * 100`
- `calculateROCP(closes, period)`: `(close[i] / close[i - period]) - 1`
- `calculateROCR(closes, period)`: `close[i] / close[i - period]`
- `calculateROCR100(closes, period)`: `(close[i] / close[i - period]) * 100`
- `calculateTRIX(closes, period)`: 1-period percentage rate of change of triple-smoothed EMA
- `calculateULTOSC(candles, short, medium, long)`: weighted average of Buying Pressure / True Range ratios across 3 periods

### 3.2 Warm-Up & Numerical Edge-Case Policy
- **Warm-up `null` representation**: Indices without sufficient history must be `null` (never `0`, since `0` is a valid indicator value).
- **Comparisons with `null`**: Any comparison or arithmetic involving `null` evaluates to `false` (or `null` in arithmetic) so warm-up candles never trigger false signals.
- **Edge cases**: Guard against zero denominators (`close[i - period] === 0`), `NaN`, and `Infinity` by returning `null`.

### 3.3 Backtesting Pipeline & Look-Ahead Prevention (`server/services/backtestService.js`)
1. Validate candle array (non-empty, max `100,000` candles, finite OHLCV numbers, ascending timestamps).
2. Parse & validate `entry_rule` and `exit_rule` ASTs once before simulation.
3. Deduplicate and precompute all referenced indicator series once per backtest run using a per-run `Map` keyed by `${name}:${params.join(",")}`.
4. Bind only historical/current candle values (`candles[i]`) and precomputed indicator values at index `i` into the per-candle `env`—never expose `candles[i + 1]` or raw arrays to prevent look-ahead bias.

---

## 4. Layer 3: Restricted Mathematical Formula AST Evaluator (`server/services/formulaEvaluator.js`)
- **Purpose**: Allow user/AI-defined custom mathematical formulas (e.g., `(close - ema(20)) / ema(20) * 100`) without arbitrary JS execution.
- **Implementation**:
  - Parse formulas into a restricted arithmetic/logical AST (no `vm`, `eval`, `Function`, `process`, `require`, `fs`, or host object references).
  - Evaluate the AST per candle against validated `env` values, coercing non-finite results (`NaN`, `Infinity`) to `null`.
  - Enforce formula length, AST depth, and candle count limits before evaluation.

---

## 5. Standardized Error Codes
- `ERR_INVALID_INDICATOR`: Identifier not in `ALLOWED_INDICATORS`.
- `ERR_INVALID_PARAMETER`: Invalid period count, type, or ordering.
- `ERR_INVALID_DSL` / `ERR_INVALID_FORMULA`: Syntax error or disallowed operator/token.
- `ERR_RESOURCE_LIMIT`: Exceeded max expression length, AST depth, or candle count.

---

## 6. Verification Plan (`server/test/sandbox_dsl_whitelist.test.js`)
- **Whitelist & Grammar**: Accepts `mom(10) > 0 && ultosc(7, 14, 28) < 30` and `(close - ema(20)) / ema(20) * 100 > 2`; rejects `process.exit(1)`, property access (`.`), assignment (`=`), unknown identifiers, and negative/out-of-order periods.
- **Indicator Accuracy & Edge Cases**: Verifies `MOM`, `ROC`, `ROCP`, `ROCR`, `ROCR100`, `TRIX`, `ULTOSC` against reference values, `null` warm-up periods, and zero-denominator safety.
- **Backtest Integration**: Verifies per-run indicator caching (no duplicate calculation), `null` warm-up rule evaluation, and no look-ahead bias.
