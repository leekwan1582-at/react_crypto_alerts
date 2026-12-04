# Strategy Manager — Technical & Functional Specification

**Status:** Draft for Standalone Extraction  
**Source Module:** `react_crypto_alerts` (`/strategy` & `/api/strategy`)  
**Target:** Standalone Root Folder Extraction

---

## 1. Overview & Purpose

The **Strategy Manager** is a full-stack Master-Detail CRUD workspace for creating, validating, organizing, importing/exporting, and managing **Gunbot Quant (GQ)** algorithmic trading strategy presets.

Currently embedded inside `react_crypto_alerts`, it allows traders to:
- Browse and filter saved trading strategies by name, strategy code, timeframe (`15m`, `1h`, `4h`, `1d`, `1w`), or default status.
- Configure parameters for **40+ Gunbot Quant strategies** across multiple strategy groups (Trend, Mean Reversion, Volatility, Momentum, Custom Rule DSL).
- Write and validate **`CUSTOM_RULE_DSL`** buy/sell expressions safely.
- Import and export **Gunbot-compatible JSON** configurations.
- Atomically designate one **Default Strategy** per user.
- Launch any saved strategy directly into the **Backtest Lab** (`/backtest`).

---

## 2. Current File Inventory & Dependencies

### 2.1 Core Strategy Manager Files
| Layer | File Path (relative to `react_crypto_alerts/`) | Responsibility |
| :--- | :--- | :--- |
| **Frontend Page** | `client/src/pages/StrategyPage.jsx` | Split-view Master-Detail UI, Formik + Yup form, filter/sort, JSON import/export, dirty guard |
| **Frontend Tests** | `client/src/tests/StrategyPage.test.jsx` | Vitest + Testing Library suite for CRUD, filtering, copy, delete warning, dirty guard |
| **Backend Service** | `server/services/strategyService.js` | Validation, `CUSTOM_RULE_DSL` sanitization, IDOR-safe SQL CRUD, atomic `is_default` |
| **Backend Tests** | `server/test/strategy_crud.test.js` | `node:test` suite for validation & `/api/strategy` HTTP CRUD |
| **DB Migrations** | `server/sql/016_add_strategies_and_backtests.sql` | Initial `trading_strategies` table DDL |
| **DB Migrations** | `server/sql/017_alter_trading_strategies_crud.sql` | Adds `15m` timeframe & `updated_at` column |

### 2.2 Shared Dependencies (Must Be Extracted or Stubbed)
When moving Strategy Manager to its own root folder, the following shared modules are currently referenced:
- **Frontend**:
  - `client/src/utils/backtestCatalog.js`: `GQ_STRATEGIES_CATALOG`, `getStrategyMeta()`, `buildDefaultParamsForStrategy()`, `buildGunbotConfigExport()`
  - `client/src/api/cryptoAlertsApi.js`: `fetchStrategies()`, `fetchStrategyById()`, `createStrategy()`, `updateStrategy()`, `patchStrategy()`, `deleteStrategy()`
  - `client/src/atoms/cryptoAlertsAtoms.js`: `savedStrategiesAtom`, `activeBacktestConfigAtom`
  - `client/src/components/common/Navbar.jsx`: Top navigation bar
- **Backend**:
  - `server/routes/alertRoutes.js`: Express routes for `/api/strategy` and `/api/strategy/:id`
  - `server/services/backtestService.js`: `STRATEGIES_CATALOG` (used to validate `strategy_code`)
  - `server/middleware/authMiddleware.js`: `requireAuth` / JWT & PAT authentication
  - `server/config/db.js`: `mysql2/promise` connection pool

---

## 3. Database Schema (`trading_strategies`)

Defined across `016_add_strategies_and_backtests.sql` and `017_alter_trading_strategies_crud.sql`:

```sql
CREATE TABLE IF NOT EXISTS trading_strategies (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id INT UNSIGNED NOT NULL,
    name VARCHAR(100) NOT NULL,
    strategy_code VARCHAR(50) NOT NULL,
    timeframe ENUM('15m', '1h', '4h', '1d', '1w') NOT NULL DEFAULT '1d',
    params_json LONGTEXT NOT NULL,
    is_default BOOLEAN NOT NULL DEFAULT FALSE,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_strategies_user (user_id, created_at DESC),
    CONSTRAINT fk_strategies_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

> **Extraction Note:** If the standalone Strategy Manager uses its own database without `users`, either retain a lightweight `users` table for auth or replace `fk_strategies_user` with a standalone `owner_id` / local auth table.

---

## 4. Backend Technical Specification

### 4.1 REST API Endpoints
All endpoints require authentication (`req.user.id`) and enforce **IDOR protection** (users can only read/modify/delete their own strategies).

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/strategy` | List all saved strategies for the authenticated user |
| `GET` | `/api/strategy/:id` | Fetch a single strategy by ID (404 if not found or not owned) |
| `POST` | `/api/strategy` | Create a new strategy preset |
| `PUT` | `/api/strategy/:id` | Full update of an existing strategy |
| `PATCH` | `/api/strategy/:id` | Partial update (e.g., toggle `is_default` or merge `params_json`) |
| `DELETE` | `/api/strategy/:id` | Delete a strategy by ID |

### 4.2 Validation & Security Rules (`strategyService.js`)
- **`name`**: HTML tags stripped (`sanitizeStrategyName`), trimmed, required, 3–100 characters.
- **`strategy_code`**: Must exist in `VALID_STRATEGY_CODES` (40+ Gunbot Quant strategies).
- **`timeframe`**: Must be one of `['15m', '1h', '4h', '1d', '1w']`.
- **`params_json`**: Validated JSON object of strategy parameters.
- **`CUSTOM_RULE_DSL` Sanitization**:
  - `buy_rule` and `sell_rule` must be non-empty strings ≤ 255 characters.
  - Strictly matched against `^[a-zA-Z0-9_.\s<>=&|!-]+$` to prevent code injection.
- **Atomic `is_default`**: Setting `is_default: true` on a strategy clears `is_default = FALSE` on all other strategies belonging to the same `user_id` within the same update flow.

---

## 5. Frontend Technical Specification (`StrategyPage.jsx`)

### 5.1 Routing (`wouter`)
- `/strategy` — Opens Strategy Manager (selects first/default strategy or blank creation form).
- `/strategy/:id` — Deep-links directly to a specific strategy in the detail editor.

### 5.2 UI Architecture (Master-Detail Split View)
- **Left Pane (Master List)**:
  - Search input (filters by `name` or `strategy_code`).
  - Filter pills: `All`, `Default`, `Intraday (15m/1h)`, `Swing (4h/1d/1w)`.
  - Sort selector (Newest, Name A–Z).
  - Strategy cards showing name, strategy code badge, timeframe badge, and `Default` star badge.
- **Right Pane (Detail Editor)**:
  - **Formik + Yup** form (`name`, `strategy_code` grouped dropdown, `timeframe`, `is_default` toggle, dynamic parameter inputs).
  - **Action Bar**: `Save`, `Save as New Copy`, `Set as Default`, `Export Gunbot JSON`, `Import JSON`, `Launch in Backtest Lab`, and `Delete` (with SweetAlert2 confirmation, plus extra warning when deleting the default strategy).
  - **Dirty Navigation Guard**: Prompts the user before switching strategies or navigating away if unsaved form changes exist.

---

## 6. User Examples & Workflows

### Example 1: Creating a New Swing Strategy
1. User navigates to `/strategy` and clicks **"+ New Strategy"**.
2. Enters Name: `BTC Daily RSI Reversal`.
3. Selects Strategy Code: `RSI_MEAN_REVERSION` and Timeframe: `1d`.
4. Adjusts parameters (e.g., `rsi_period: 14`, `oversold: 30`, `overbought: 70`).
5. Clicks **Save**. `POST /api/strategy` persists the record and adds it to `savedStrategiesAtom`.

### Example 2: Using `CUSTOM_RULE_DSL`
1. User selects `CUSTOM_RULE_DSL` as the strategy code.
2. Enters Buy Rule: `rsi_14 < 32 && close > ema_200`.
3. Enters Sell Rule: `rsi_14 > 72 || close < ema_50`.
4. Backend `validateDslRule()` verifies characters against the whitelist and saves the rule.

### Example 3: Duplicating & Setting Default
1. User selects an existing strategy and clicks **Save as New Copy**.
2. Modifies timeframe from `1d` to `4h` and saves.
3. Clicks **Set as Default** (`PATCH /api/strategy/:id` with `{ is_default: true }`), which atomically promotes it and unsets the previous default.

### Example 4: Exporting to Gunbot JSON & Backtesting
1. User clicks **Export Gunbot JSON** to download/copy the formatted Gunbot configuration via `buildGunbotConfigExport()`.
2. User clicks **Launch in Backtest Lab**, which writes the strategy config to `activeBacktestConfigAtom` and navigates to `/backtest`.

---

## 7. Standalone Extraction Plan (Moving to Another Root Folder)

1. **Create New Root Directory**: e.g., `/home/leekwan/code/cico/strategy_manager/` with `client/` and `server/` subdirectories.
2. **Extract Backend**:
   - Copy `strategyService.js`, `strategy_crud.test.js`, and `016`/`017` SQL migrations.
   - Extract `STRATEGIES_CATALOG` from `backtestService.js` into a standalone `server/config/strategiesCatalog.js`.
   - Create a minimal `server/index.js` and `server/routes/strategyRoutes.js` mounting `/api/strategy`.
3. **Extract Frontend**:
   - Copy `StrategyPage.jsx`, `StrategyPage.test.jsx`, and `backtestCatalog.js`.
   - Create a minimal `client/src/App.jsx` with `/strategy` and `/strategy/:id` routes, plus standalone `strategyApi.js` and `strategyAtoms.js`.
4. **Decouple Cross-App Links**:
   - In standalone mode, either hide/disable **Launch in Backtest Lab** or configure it to link to an external Backtest URL via `VITE_BACKTEST_URL`.
5. **Verify**:
   - Run `npm test` in `strategy_manager/server` and `npm run lint && npm run test:run && npm run build` in `strategy_manager/client`.
