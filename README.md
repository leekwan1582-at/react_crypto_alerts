# CryptoAlert SG (`react_crypto_alerts`)

> **Real-Time Crypto Price Alerts, 150+ TA-Lib Indicators, Quantitative Backtesting & AI Strategy Intelligence.**

[![License: ISC](https://img.shields.io/badge/License-ISC-blue.svg)](https://opensource.org/licenses/ISC)
[![Node.js](https://img.shields.io/badge/Node.js-22%2B-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![Express](https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white)](https://expressjs.com/)

---

## Description

**CryptoAlert SG** is a full-stack React 19 + Express 5 monorepo for cryptocurrency market monitoring, automated price/technical-indicator alerting, quantitative strategy backtesting, and AI-assisted strategy design.

- **Problem it solves:** Crypto traders often juggle disconnected exchange tabs, manual spreadsheet backtests, and brittle alert scripts. CryptoAlert SG unifies live multi-exchange market data, automated alerting, 40+ quantitative strategies, and an AI Strategy Agent in one self-hosted workspace.
- **Target Audience:** Retail and quantitative crypto traders, algorithmic strategy developers, and technical analysts.

---

## Features

- **Real-Time Price & Indicator Alerts:** Track `ABOVE`, `BELOW`, `PCT_CHANGE_24H`, `TRAILING_STOP`, and technical indicator alerts (`RSI`, `SMA_CROSS`, `MACD`, `VOLUME_SPIKE`) with live Server-Sent Events (SSE) updates and multi-channel dispatch (In-App, Email, Telegram, Discord).
- **Quantitative Backtest Lab:** Simulate **40 Gunbot Quant strategies** plus custom `CUSTOM_RULE_DSL` rules across `15m`, `1h`, `4h`, `1d`, and `1w` timeframes with 15+ KPI metrics (Net Return %, Win Rate, Profit Factor, Max Drawdown, Sharpe).
- **150+ TA-Lib Indicators in `CUSTOM_RULE_DSL`:** Write declarative entry/exit rules using any TA-Lib indicator (e.g., `mom(10) > 0 && ultosc(7, 14, 28) < 30`, `rsi(14) < 30 && close > ema(200)`).
- **AI Strategy Agent Runner:** Draft, backtest, tune, and validate strategies using natural language via **Google Gemini** or a local **Llama (`llama.cpp`)** server with tool-calling (`list_talib_indicators`, `list_strategy_catalog`, `run_quick_backtest`, `validate_strategy_draft`).
- **Coin Deep Analysis & Printable Reports:** Automated technical + sentiment scoring with 200W SMA valuation signals and printable PDF/HTML reports.

---

## Screenshots

<!-- TODO: Add Dashboard screenshot here: ![Dashboard](docs/screenshots/dashboard.png) -->
*Dashboard & Live Watchlist — screenshot placeholder*

<!-- TODO: Add Strategy & AI Agent Runner screenshot here: ![AI Strategy Runner](docs/screenshots/strategy-ai-runner.png) -->
*Strategy Manager & AI Agent Runner — screenshot placeholder*

<!-- TODO: Add Backtest Lab screenshot here: ![Backtest Lab](docs/screenshots/backtest-lab.png) -->
*Quantitative Backtest Lab — screenshot placeholder*

---

## Technologies Used

- **Frontend (`/client`):** React 19, Vite 7, Wouter, Jotai, Formik, Yup, Axios, Bootstrap 5, ApexCharts, SweetAlert2, Vitest, ESLint
- **Backend (`/server`):** Node.js, Express 5, MySQL (`mysql2/promise`), EJS, CCXT, `ta-lib`, `dotenv`
- **AI Providers:** Google Gemini (OpenAI-compatible endpoint) or local `llama-server` (`granite-4.2-3b-Q4_K_M.gguf` via Docker)

---

## Installation

### Prerequisites
- **Node.js** `22+` and **npm**
- **MySQL** `8.0+`
- *(Optional, for local AI)* **Docker** + **Docker Compose**

### Steps

1. **Clone the repository:**
   ```bash
   git clone git@github.com:leekwan1582-at/react_crypto_alerts.git
   cd react_crypto_alerts
   ```

2. **Install dependencies:**
   ```bash
   npm install
   npm --prefix server install
   npm --prefix client install
   ```

3. **Configure environment variables:**
   ```bash
   cp server/.env.example server/.env
   ```
   Edit `server/.env` with your MySQL credentials (`DB_HOST`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`), `JWT_SECRET`, and AI provider settings (`LLM_PROVIDER=gemini` with `GEMINI_API_KEY`, or `LLM_PROVIDER=llama` with `LLAMA_BASE_URL=http://127.0.0.1:8080`).

4. **Initialize & seed the database:**
   ```bash
   npm run seed
   ```

5. **Start the development servers:**
   ```bash
   npm run dev
   ```
   - Frontend (Vite): `http://localhost:5173`
   - Backend (Express API): `http://localhost:3000`

---

## Usage

1. Open `http://localhost:5173` and register or log in.
2. **Dashboard:** View your watchlist, 24h market changes, and create price or indicator alerts.
3. **Strategy Manager (`/strategy`):** Create, edit, or test `CUSTOM_RULE_DSL` presets, or open the **🤖 AI Strategy Agent Runner** to generate and backtest strategies from natural language (e.g., *"Create a long-only ETH/USDT 4h trend strategy using TA-Lib indicators and run a quick backtest"*).
4. **Backtest Lab (`/backtest`):** Compare strategies side-by-side and inspect trade logs and equity curves.

### Useful Commands
- `npm test` — Run both server (`node --test`) and client (`vitest run`) test suites
- `npm run lint` — Run ESLint on `client/`
- `npm run build` — Build the production frontend bundle

---

## Contributing

Contributions are welcome! Please fork the repository, create a feature branch (`git checkout -b feat/your-feature`), ensure `npm test` and `npm run lint` pass, and open a Pull Request.

---

## License

This project is licensed under the **ISC License** — see `package.json` for details.

---

## Acknowledgments

- [CCXT](https://github.com/ccxt/ccxt) for unified cryptocurrency exchange market data
- [TA-Lib](https://ta-lib.org/) for technical analysis indicator calculations
- [ApexCharts](https://apexcharts.com/) for interactive candlestick and equity-curve visualizations
- **Author:** Lee Kwan
