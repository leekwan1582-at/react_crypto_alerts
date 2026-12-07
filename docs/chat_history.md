# Chat History Summary (`/strategy` & AI Agent Integration)

**Date:** 2026-12-05 – 2026-12-07  
**Project:** `react_crypto_alerts`

---

## 1. Strategy Types & Purpose
- **40 Gunbot Quant (GQ) strategies** across **7 groups** in `client/src/utils/backtestCatalog.js`.
- Reusable presets are identified by `(id, user_id)` in `trading_strategies` and by `strategy_code` + `timeframe` + `params`.
- `/backtest` allows loading any saved preset directly into the Single Strategy Backtest form.

## 2. WSL Environment Setup Fix
- Diagnosed `npm run dev` failing because WSL was resolving Windows' `npm` (`/mnt/c/Program Files/nodejs//npm`) and `cmd.exe` on a `\\wsl.localhost\...` UNC path.
- Resolved by installing Node.js natively in Ubuntu via `nvm` and installing dependencies in `server/` and `client/`.

## 3. `/strategy` UX Enhancements
- **Clickable Strategy Cards** ([`StrategyPage.jsx`](file:///home/leekwan/code/react_crypto_alerts/client/src/pages/StrategyPage.jsx)): Made the entire saved strategy card clickable/keyboard-accessible to highlight and edit, with `e.stopPropagation()` on action buttons (`⭐`, `📋`, `Edit`, `Delete`).
- **User Help Guide** ([`StrategyPage.jsx`](file:///home/leekwan/code/react_crypto_alerts/client/src/pages/StrategyPage.jsx)): Added a collapsible **❓ Help** panel explaining how to select, create/duplicate, set default, import/export JSON, and backtest.

## 4. AI Agent Loop Integration (`/api/strategy/ai-assist`)
- **LLM Client** ([`llmClient.js`](file:///home/leekwan/code/react_crypto_alerts/server/services/llmClient.js)): Supports `gemini` and `llama`, returning `{ message, llm_ms, provider, model }`.
- **Agent Tools** ([`strategyAgentTools.js`](file:///home/leekwan/code/react_crypto_alerts/server/services/strategyAgentTools.js)):
  - `list_strategy_catalog`
  - `list_user_strategies`
  - `validate_strategy_draft` (appends `-AI` suffix and merges `defaultParams` such as `atr_period`)
  - `run_quick_backtest` (fixed to call `backtestService.simulateSingleAssetBacktest`)
  - `create_alert_draft`
- **Agent Loop** ([`strategyAgentLoop.js`](file:///home/leekwan/code/react_crypto_alerts/server/services/strategyAgentLoop.js)): Implements system/user prompts, `maxSteps` (1–10), deadline timer (`DeadlineExceededError`), JSON argument validation, and trace/timing collection.
- **Two-Column AI Runner UI** ([`StrategyAiRunnerPanel.jsx`](file:///home/leekwan/code/react_crypto_alerts/client/src/components/strategy/StrategyAiRunnerPanel.jsx)):
  - Left: Task Prompt, `max_steps`, `timeout_s`, **Run Agent**, and **Sample Prompts by Tool** dropdown.
  - Right: Live status, answer, `model`/`provider` & timings, tool trace, **Apply Draft to Editor**, and **Alert Draft Ready**.
- **Unit Tests**: [`strategy_ai_loop.test.js`](file:///home/leekwan/code/react_crypto_alerts/server/test/strategy_ai_loop.test.js).

## 5. Dynamic Indicators, `CUSTOM_RULE_DSL` & Sandbox Plan
- Evaluated adding `MOM`, `ROC`, `ROCP`, `ROCR`, `ROCR100`, `TRIX`, and `ULTOSC` via a declarative indicator registry + `CUSTOM_RULE_DSL` + isolated `worker_threads` / `vm` sandbox.
- Saved plan to [`sandbox_dsl_whitelist_plan.md`](file:///home/leekwan/code/react_crypto_alerts/docs/sandbox_dsl_whitelist_plan.md).

## 6. Assessment Documentation & Architecture Q&A
- Created [`submission.md`](file:///home/leekwan/code/react_crypto_alerts/docs/submission.md) scoped to `/strategy`, including:
  - Problem solved & overview
  - Mermaid `erDiagram` (Section 2)
  - Architecture flowchart, Middleware (`authMiddleware.js`), Repository (`strategyRepository.js`), and IDOR protection details (Section 3)
  - Verification & testing commands (Section 4)
  - 9-point Assessment Criteria Verification table with clickable `file://` links (Section 5)
- Clarified REST behavior for `GET /api/strategy/:id` (returns JSON `200`/`404`, no redirect to `GET /api/strategy`), `CUSTOM_RULE_DSL` safe evaluation, and React entry point patterns (`index.html` → `main.jsx` → `App.jsx` vs. Next.js/MPA/Islands/Micro-Frontends).
