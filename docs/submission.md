# Project Assessment Submission — `/strategy` Endpoint

## 1. Overview & Problem Solved
The `/strategy` endpoint (backed by `/api/strategy` and `/api/strategy/ai-assist`) provides a full-stack **Strategy Manager & AI Agent Runner** for Gunbot Quant algorithmic trading presets.

It solves three core problems:
1. **Reusable Strategy Presets**: Traders save, search, filter, duplicate, import/export (Gunbot JSON), and set a **Default Strategy** (`is_default`) without re-entering parameters.
2. **Server-Side Validation & Security**: Enforces IDOR-safe per-user ownership, validates `strategy_code` against the 40-strategy catalog, validates timeframes (`15m`, `1h`, `4h`, `1d`, `1w`), and sanitizes `CUSTOM_RULE_DSL` expressions.
3. **AI-Assisted Strategy Drafting & Tool-Calling**: Integrates an LLM agent loop directly into `/strategy` so traders can generate, backtest, audit, and validate strategy presets using natural language.

---

## 2. Logical Schema Diagram (`/strategy`)

```mermaid
erDiagram
    USERS ||--o{ TRADING_STRATEGIES : "owns (user_id)"
    TRADING_STRATEGIES }o--|| STRATEGY_CATALOG : "uses (strategy_code)"

    USERS {
        int id PK
        string email
        string role
    }

    TRADING_STRATEGIES {
        int id PK
        int user_id FK "IDOR-scoped owner"
        string name "3-100 chars, -AI suffix for AI drafts"
        string strategy_code FK "One of 40 Gunbot Quant codes"
        enum timeframe "15m | 1h | 4h | 1d | 1w"
        longtext params_json "Strategy parameters & CUSTOM_RULE_DSL"
        boolean is_default "Atomic: max 1 true per user"
        datetime created_at
        datetime updated_at
    }

    STRATEGY_CATALOG {
        string code PK
        string name
        string group
        json defaultParams
    }
```

---

## 3. Architecture & Key Files

```mermaid
flowchart TD
    UI["Frontend: StrategyPage.jsx & StrategyAiRunnerPanel.jsx"] -->|"HTTP + JWT/Session"| MW["Middleware: authMiddleware.js (requireAuth)"]
    MW -->|"req.user.id (IDOR-scoped)"| RT["Routes: alertRoutes.js (/api/strategy & /api/strategy/ai-assist)"]

    RT -->|"CRUD & Validation"| SVC["Service: strategyService.js"]
    RT -->|"AI Prompt & Tool Loop"| LOOP["Agent Loop: strategyAgentLoop.js"]

    LOOP -->|"Invoke LLM"| LLM["LLM Client: llmClient.js (Gemini / Llama)"]
    LOOP -->|"Execute Tools"| TOOLS["Tools: strategyAgentTools.js"]
    TOOLS -->|"Validate Draft"| SVC
    TOOLS -->|"Quick Backtest"| BT["backtestService.js"]

    SVC -->|"Parameterized SQL"| REPO["Repository: strategyRepository.js"]
    REPO --> DB[("MySQL: trading_strategies")]
```

### IDOR Protection Implementation
- **Centralized Middleware (`requireAuth`)**: Every `/api/strategy` and `/api/strategy/ai-assist` route in [`alertRoutes.js`](file:///home/leekwan/code/react_crypto_alerts/server/routes/alertRoutes.js) is gated by `requireAuth` ([`authMiddleware.js`](file:///home/leekwan/code/react_crypto_alerts/server/middleware/authMiddleware.js)), deriving `req.user.id` from the verified JWT/session rather than client input.
- **User-Scoped Database Queries**: All queries in [`strategyRepository.js`](file:///home/leekwan/code/react_crypto_alerts/server/repositories/strategyRepository.js) enforce `user_id = ?` in the `WHERE` clause:
  - `findByIdAndUser(userId, strategyId)` (`WHERE id = ? AND user_id = ?` → returns `404` if not owned)
  - `listByUser(userId, filters)` (`WHERE user_id = ?`)
  - `updateStrategyRecord(userId, strategyId, ...)` (`WHERE id = ? AND user_id = ?`)
  - `deleteByIdAndUser(userId, strategyId)` (`DELETE FROM trading_strategies WHERE id = ? AND user_id = ?`)
  - `clearDefaultForUser(userId, ...)` (`WHERE user_id = ?`)
- **Defense in Depth**: `trading_strategies.id` uses `INT UNSIGNED AUTO_INCREMENT`, so `WHERE id = ? AND user_id = ?` query scoping is the primary defense against ID enumeration.

### Backend (`/api/strategy`)
- **Middleware** ([`server/middleware/authMiddleware.js`](file:///home/leekwan/code/react_crypto_alerts/server/middleware/authMiddleware.js)):
  - `requireAuth` — Verifies JWT/PAT/session authentication and attaches `req.user` (`req.user.id`) to enforce IDOR protection across all `/api/strategy` endpoints.
- **Routes** ([`server/routes/alertRoutes.js`](file:///home/leekwan/code/react_crypto_alerts/server/routes/alertRoutes.js)):
  - `GET /api/strategy` — List user's saved strategies with filters.
  - `GET /api/strategy/:id` — Fetch single strategy (IDOR-protected)[Insecure Direct Object Reference ].
  - `POST /api/strategy` — Create validated strategy preset.
  - `PUT /api/strategy/:id` / `PATCH /api/strategy/:id` — Full/partial update & atomic `is_default`.
  - `DELETE /api/strategy/:id` — Delete strategy preset.
  - `POST /api/strategy/ai-assist` — Execute the AI Strategy Agent loop.
- **CRUD & Validation Service** ([`server/services/strategyService.js`](file:///home/leekwan/code/react_crypto_alerts/server/services/strategyService.js)):
  - HTML tag stripping, `VALID_STRATEGY_CODES` & `VALID_TIMEFRAMES` checks, and `CUSTOM_RULE_DSL` regex sanitization.
- **LLM Client** ([`server/services/llmClient.js`](file:///home/leekwan/code/react_crypto_alerts/server/services/llmClient.js)):
  - Supports `LLM_PROVIDER=gemini` (Gemini OpenAI-compatible API) and `LLM_PROVIDER=llama` (local `llama-server /v1/chat/completions` with `enable_thinking: false`), returning `{ message, llm_ms, provider, model }`.
- **Data / Repository Layer** ([`server/repositories/strategyRepository.js`](file:///home/leekwan/code/react_crypto_alerts/server/repositories/strategyRepository.js)):
  - Encapsulates parameterized MySQL queries against `trading_strategies` (`listByUser`, `findByIdAndUser`, `create`, `update`, `clearDefaultForUser`, `deleteByIdAndUser`) with `user_id` scoping.
- **Agent Tools** ([`server/services/strategyAgentTools.js`](file:///home/leekwan/code/react_crypto_alerts/server/services/strategyAgentTools.js)):
  - `list_strategy_catalog` — Search/list available Gunbot Quant strategies and default parameters.
  - `list_user_strategies` — IDOR-safe listing of the user's saved presets.
  - `validate_strategy_draft` — Appends `-AI` suffix, merges `defaultParams` (e.g., `atr_period`), and validates via `strategyService`.
  - `run_quick_backtest` — Runs `backtestService.simulateSingleAssetBacktest` and returns summary metrics (`totalReturnPct`, `winRate`, `maxDrawdownPct`, `sharpeRatio`, `totalTrades`).
  - `create_alert_draft` — Validates and returns a `draftAlert` (`symbol`, `condition`, `target_price`, `note`).
- **Agent Loop** ([`server/services/strategyAgentLoop.js`](file:///home/leekwan/code/react_crypto_alerts/server/services/strategyAgentLoop.js)):
  - Initializes system/user prompts, enforces `maxSteps` (1–10) and deadline timer (`DeadlineExceededError`), parses tool-call JSON arguments (tracking `validation_errors`), and returns `{ answer, model, provider, draftStrategy, draftAlert, trace, timings }`.

### Frontend (`/strategy`)
- **Strategy Manager Page** ([`client/src/pages/StrategyPage.jsx`](file:///home/leekwan/code/react_crypto_alerts/client/src/pages/StrategyPage.jsx)):
  - Master-Detail split view with clickable/highlightable strategy cards, search/filter/sort, Formik + Yup validation, Gunbot JSON import/export, **❓ Help** guide, and **🤖 AI Agent** toggle.
- **AI Agent Runner Panel** ([`client/src/components/strategy/StrategyAiRunnerPanel.jsx`](file:///home/leekwan/code/react_crypto_alerts/client/src/components/strategy/StrategyAiRunnerPanel.jsx)):
  - Two-column UI (**Agent Task Runner** on the left with Task Prompt, `max_steps`, `timeout_s`, and **Sample Prompts by Tool** dropdown; **Execution Result & Trace** on the right with live status, answer, model/timings, tool trace, **Apply Draft to Editor**, and **Alert Draft Ready**).

---

## 4. Verification & Testing
- **Backend AI Loop Tests**: [`server/test/strategy_ai_loop.test.js`](file:///home/leekwan/code/react_crypto_alerts/server/test/strategy_ai_loop.test.js)
  - Covers direct answers, multi-step tool calling with `draftStrategy`, invalid JSON tool arguments (`validation_errors`), `maxSteps` limit, `DeadlineExceededError`, `-AI` suffix + `defaultParams` merge, and `create_alert_draft`.
- **Backend CRUD Tests**: [`server/test/strategy_crud.test.js`](file:///home/leekwan/code/react_crypto_alerts/server/test/strategy_crud.test.js)
- **Frontend Tests**: [`client/src/tests/StrategyPage.test.jsx`](file:///home/leekwan/code/react_crypto_alerts/client/src/tests/StrategyPage.test.jsx)

Run tests from the workspace root or WSL terminal:
```bash
npm --prefix server test -- test/strategy_ai_loop.test.js
npm --prefix server test -- test/strategy_crud.test.js
npm --prefix client test -- --run src/tests/StrategyPage.test.jsx
```

---

## 5. Assessment Criteria Verification

| # | Requirement | Where Implemented |
| :--- | :--- | :--- |
| 1 | **Process form input** | [`StrategyPage.jsx`](file:///home/leekwan/code/react_crypto_alerts/client/src/pages/StrategyPage.jsx) processes strategy creation/editing via Formik + Yup (`handleSubmit`, `strategyFormSchema`); [`StrategyAiRunnerPanel.jsx`](file:///home/leekwan/code/react_crypto_alerts/client/src/components/strategy/StrategyAiRunnerPanel.jsx) processes AI prompt, `maxSteps`, and `timeoutS` inputs. |
| 2 | **Create, update, and delete elements from an array in state** | [`StrategyPage.jsx`](file:///home/leekwan/code/react_crypto_alerts/client/src/pages/StrategyPage.jsx) manages `savedStrategies` (`savedStrategiesAtom`), updating the array on `createStrategy`, `updateStrategy`/`patchStrategy`, and `deleteStrategy`. |
| 3 | **At least 2 `useState` hooks** | [`StrategyPage.jsx`](file:///home/leekwan/code/react_crypto_alerts/client/src/pages/StrategyPage.jsx) (`selectedStrategy`, `draftOverride`, `statusMsg`, `showHelp`, `showAiRunner`, `searchQuery`, `activeFilter`, `sortBy`, `loading`) and [`StrategyAiRunnerPanel.jsx`](file:///home/leekwan/code/react_crypto_alerts/client/src/components/strategy/StrategyAiRunnerPanel.jsx) (`prompt`, `maxSteps`, `timeoutS`, `running`, `error`, `result`). |
| 4 | **At least 1 `useEffect` hook** | [`StrategyPage.jsx`](file:///home/leekwan/code/react_crypto_alerts/client/src/pages/StrategyPage.jsx) uses `useEffect` to fetch saved strategies on mount (`loadStrategies`) and sync `/strategy/:id` route selection. |
| 5 | **At least 2 instances of processing form controls** | (1) [`StrategyPage.jsx`](file:///home/leekwan/code/react_crypto_alerts/client/src/pages/StrategyPage.jsx) Formik `<Field>` controls (`name`, `strategy_code`, `timeframe`, `is_default`, `params.*`), search `<input>`, and sort `<select>`; (2) [`StrategyAiRunnerPanel.jsx`](file:///home/leekwan/code/react_crypto_alerts/client/src/components/strategy/StrategyAiRunnerPanel.jsx) `<textarea>`, `<input type="number">`, and Sample Prompts `<select>`. |
| 6 | **At least 1 component that accepts props** | [`StrategyAiRunnerPanel.jsx`](file:///home/leekwan/code/react_crypto_alerts/client/src/components/strategy/StrategyAiRunnerPanel.jsx) accepts `{ currentStrategy, onApplyDraft, onClose }` props from [`StrategyPage.jsx`](file:///home/leekwan/code/react_crypto_alerts/client/src/pages/StrategyPage.jsx). |
| 7 | **At least 1 instance of consuming a RESTful API or JSON file** | [`cryptoAlertsApi.js`](file:///home/leekwan/code/react_crypto_alerts/client/src/api/cryptoAlertsApi.js) consumes `/api/strategy`, `/api/strategy/:id`, and `/api/strategy/ai-assist`; [`StrategyPage.jsx`](file:///home/leekwan/code/react_crypto_alerts/client/src/pages/StrategyPage.jsx) also imports/exports Gunbot JSON files. |
| 8 | **At least 1 instance of sharing a state property with another component** | `savedStrategiesAtom` and `activeBacktestConfigAtom` (Jotai) in [`cryptoAlertsAtoms.js`](file:///home/leekwan/code/react_crypto_alerts/client/src/atoms/cryptoAlertsAtoms.js) are shared between [`StrategyPage.jsx`](file:///home/leekwan/code/react_crypto_alerts/client/src/pages/StrategyPage.jsx) and [`BacktestPage.jsx`](file:///home/leekwan/code/react_crypto_alerts/client/src/pages/BacktestPage.jsx); `currentStrategy` / `onApplyDraft` are shared between [`StrategyPage.jsx`](file:///home/leekwan/code/react_crypto_alerts/client/src/pages/StrategyPage.jsx) and [`StrategyAiRunnerPanel.jsx`](file:///home/leekwan/code/react_crypto_alerts/client/src/components/strategy/StrategyAiRunnerPanel.jsx). |
| 9 | **At least 3 routes in the frontend React application** | [`App.jsx`](file:///home/leekwan/code/react_crypto_alerts/client/src/App.jsx) defines `wouter` routes including `/`, `/strategy`, `/strategy/:id`, `/backtest`, `/login`, `/register`, `/profile`, and `/api-docs`. |
