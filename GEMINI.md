# React Crypto Daily Alerts (`react_crypto_alerts`)

React 19 + Express 5 monorepo for the Crypto Daily Alerts & Market Intelligence Platform.

## Tech Stack

### Root Monorepo
- **Process Runner**: `concurrently` (`^9.2.1`)
- **Market Data**: `ccxt` (`^4.5.96`)

### Backend (`/server`)
- **Runtime & Module System**: Node.js, CommonJS (`"type": "commonjs"`)
- **Framework**: Express 5 (`^5.3.0`)
- **Database**: MySQL via `mysql2` (`^3.24.6`)
- **Templating**: EJS (`^7.0.2`) for fallback/print views
- **Environment**: `dotenv` (`^18.0.10`)
- **Dev & Testing**: `nodemon` (`^3.1.14`), Node.js built-in test runner (`node --test`)

### Frontend (`/client`)
- **Framework & Module System**: React 19 (`^19.1.0`), ES Modules (`"type": "module"`)
- **Build Tool**: Vite (`^7.1.7`) with `@vitejs/plugin-react` (`^5.0.4`)
- **Routing**: `wouter` (`^3.7.1`)
- **State Management**: `jotai` (`^2.18.0`)
- **Forms & Validation**: `formik` (`^2.4.9`), `yup` (`^1.7.1`)
- **HTTP Client**: `axios` (`^1.12.2`)
- **UI & Charts**: `bootstrap` (`^5.3.8`), `bootstrap-icons` (`^1.13.1`), `apexcharts` (`^5.8.0`), `sweetalert2` (`^11.26.21`)
- **Testing & Linting**: `vitest` (`^3.2.4`), `@testing-library/react` (`^16.3.1`), `@testing-library/jest-dom` (`^6.9.1`), `jsdom` (`^27.0.0`), ESLint (`^9.36.0`)

## Folder Structure

```text
react_crypto_alerts/
├── package.json              # Root monorepo scripts (dev, build, test, lint, seed)
├── docs/                     # Project-level documentation (e.g., strategy_manager_specification.md)
├── server/                   # Express 5 REST API backend
│   ├── index.js              # Server entry point (Express app, CORS, middleware, error handling)
│   ├── seed.js               # Database schema migration & seeding script
│   ├── config/               # Database (db.js) and chart (chartConfig.js) configuration
│   ├── routes/               # Express route definitions (alertRoutes.js)
│   ├── middleware/           # Auth & RBAC middleware (authMiddleware.js)
│   ├── services/             # Business logic (auth, crypto, price, indicators, backtest, strategy, Gemini AI, SSE, scheduler, notifications)
│   ├── sql/                  # Base schema (schema.sql) and numbered SQL migrations (001–017)
│   ├── data/                 # Static/fallback JSON data (market_catalog.json, fallback_d1.json)
│   ├── views/                # EJS templates (index, login, register, swagger, report_print, partials)
│   ├── public/               # Static assets (css, js)
│   ├── docs/                 # OpenAPI spec (openapi.json) and implementation plans
│   └── test/                 # Node.js test suites (*.test.js)
└── client/                   # React 19 + Vite SPA frontend
    ├── index.html            # HTML entry point
    ├── vite.config.js        # Vite & Vitest config (proxies /api and /reports to localhost:3000)
    ├── eslint.config.js      # Flat ESLint config
    └── src/
        ├── main.jsx          # React root mount & Bootstrap/CSS imports
        ├── App.jsx           # Wouter router, auth bootstrap (/api/auth/me), global SSE stream
        ├── index.css         # Global styles
        ├── api/              # Axios API client modules
        ├── atoms/            # Jotai state atoms
        ├── hooks/            # Custom React hooks (e.g., useRealtimeStream.js)
        ├── pages/            # Route page components (Dashboard, Login, Register, Profile, Strategy, Backtest, ReportPrint, ApiDocs)
        ├── components/       # Reusable UI components
        ├── utils/            # Frontend helper utilities
        └── tests/            # Vitest setup (setupTests.js) and component/unit tests
```

## Key Entry Points

- **Backend Server**: `server/index.js` — Initializes Express 5, configures CORS (supporting `http://localhost:5173` with credentials), mounts `routes/alertRoutes.js`, sets up 404/error JSON handlers, and starts `schedulerService.startScheduler()` on port `3000` (or `process.env.PORT`).
- **Database Seeding/Migrations**: `server/seed.js` — Executes SQL schema and migrations.
- **Frontend Mount**: `client/src/main.jsx` — Imports Bootstrap CSS/JS, Bootstrap Icons, `index.css`, and mounts `<App />` into `#root`.
- **Frontend Router & Session**: `client/src/App.jsx` — Defines `wouter` routes (`/`, `/login`, `/register`, `/profile`, `/reports/:id/print`, `/api-docs`, `/backtest`, `/strategy`, `/strategy/:id`), verifies session via `GET /api/auth/me`, redirects unauthenticated users on protected routes to `/login`, and maintains the global SSE connection (`useRealtimeStream`).

## Build, Test & Development Commands

Run from the root directory:

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start both `server` (nodemon) and `client` (Vite on port `5173`) concurrently |
| `npm run dev:server` | Start only the backend dev server (`nodemon index.js`) |
| `npm run dev:client` | Start only the frontend dev server (`vite`) |
| `npm start` | Start the backend server in production mode (`node index.js`) |
| `npm run build` | Build the frontend for production (`vite build` in `client/`) |
| `npm test` | Run both server (`node --test`) and client (`vitest run`) test suites |
| `npm run test:server` | Run backend tests (`node --test "test/**/*.test.js"`) |
| `npm run test:client` | Run frontend tests (`vitest run`) |
| `npm run lint` | Run ESLint across `client/` |
| `npm run seed` | Run database migrations/seeding (`node seed.js` in `server/`) |

## Coding Conventions

- **Module Systems**:
  - `server/` uses **CommonJS** (`require` / `module.exports`).
  - `client/` uses **ES Modules** (`import` / `export`).
- **Linting (`client/eslint.config.js`)**:
  - Flat ESLint config targeting `**/*.{js,jsx}` with `eslint-plugin-react-hooks` and `eslint-plugin-react-refresh`.
  - `no-unused-vars` is an error, ignoring variables matching `^[A-Z_]` and arguments matching `^_`.
- **Documentation**:
  - Top-of-file JSDoc blocks (`@file`, `@description`, `@module`) are used on key entry points and modules.
- **API & Proxy**:
  - Vite dev server proxies `/api` and `/reports` requests to `http://localhost:3000`.
  - Backend `/api/*` routes return structured JSON errors (`{ success: false, error: ... }`).
- **Environment Variables**:
  - Configured in `server/.env` (see `server/.env.example` for `DB_*`, `CHART_*`, `CRON_*`, `JWT_*`, and optional `GEMINI_*` variables).
