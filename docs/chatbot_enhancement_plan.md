# Implementation Plan: Full-Blown Strategy AI Chatbot (`StrategyAiRunnerPanel.jsx`)

**Status:** Draft  
**Target Files:** `client/src/components/strategy/StrategyAiRunnerPanel.jsx`, `server/routes/alertRoutes.js`, `server/services/strategyAgentLoop.js`

---

## 1. Goal
Upgrade `StrategyAiRunnerPanel.jsx` from a single-shot prompt runner into a **full-blown multi-turn AI Chatbot** that retains conversation history, supports iterative strategy refinement, and renders rich Markdown responses with inline tool traces and one-click draft actions.

---

## 2. Backend: MariaDB Persistence & Multi-Turn History
- **Database Schema (`server/sql/019_add_strategy_chat.sql`)**:
  - `strategy_conversations`: `id`, `user_id` (FK to `users(id)`), `title`, `created_at`, `updated_at` (indexed on `(user_id, updated_at DESC)`).
  - `strategy_messages`: `id`, `conversation_id` (FK to `strategy_conversations(id)` `ON DELETE CASCADE`), `role` (`user` | `assistant`), `content`, `model`, `provider`, `timings_json`, `trace_json`, `draft_strategy_json`, `draft_alert_json`, `created_at` (indexed on `(conversation_id, id ASC)`).
- **3-Tier Backend Architecture**:
  - **3.1 Connection Pooling**: Uses the existing `mysql2/promise` `pool` in `server/config/db.js`.
  - **3.2 Data Layer (`server/repositories/strategyChatRepository.js`)**: Raw SQL queries only (`listConversationsByUser`, `findConversationByIdAndUser`, `createConversation`, `listMessagesByConversation`, `insertMessage`, `deleteConversationByIdAndUser`) — zero business logic.
  - **3.3 Service Layer (`server/services/strategyChatService.js` + `strategyAgentLoop.js`)**: Business rules, history windowing, IDOR checks, and LLM/tool-calling orchestration — isolated from SQL syntax and `req`/`res`.
  - **3.4 Router Layer (`server/routes/alertRoutes.js`)**: Unwraps `req.user.id` / `req.body` / `req.params`, invokes service methods, and returns formatted JSON responses:
    - `GET /api/strategy/ai-conversations` (`requireAuth`)
    - `GET /api/strategy/ai-conversations/:id/messages` (`requireAuth`)
    - `DELETE /api/strategy/ai-conversations/:id` (`requireAuth`)
    - `POST /api/strategy/ai-assist` (`requireAuth`)

---

## 3. Frontend: Full-Blown Chatbot UI (`StrategyAiRunnerPanel.jsx`)
- **Conversation State**:
  - Maintain `messages` array (`{ id, role, content, timestamp, model, provider, timings, trace, draftStrategy, draftAlert }`).
  - Persist conversation in `localStorage` (keyed by user/page) with a **Clear Chat** button in the header.
- **Scrollable Chat Feed**:
  - Auto-scroll to the latest message on send/receive.
  - **User bubbles** (right-aligned) and **Assistant bubbles** (left-aligned, rendered with `react-markdown`), with a **Copy** button (`navigator.clipboard.writeText` + `"Copied!"` feedback) on each assistant message.
  - **Inline Action Cards**: Any assistant message with `draftStrategy` or `draftAlert` renders **Apply Draft to Editor** / **Alert Draft Ready** right inside the message.
  - **Collapsible Trace & Timings**: Each assistant message has a compact toggle (`Steps • LLM ms • Tool ms`) to inspect the tool-calling trace without cluttering the chat.
- **Chat Composer & Controls**:
  - Bottom input bar with `Enter` to send (`Shift+Enter` for newline) and a **Send** button.
  - Quick **Sample Prompts by Tool** dropdown to insert starter prompts.
  - Compact settings toggle for `max_steps (1–10)` and `timeout_s (10–120)`.

---

## 4. Verification Plan
- **Backend (`server/test/strategy_ai_loop.test.js`)**:
  - Verify `history` turns are included in `messages[]` sent to `callLLM`.
- **Frontend (`client/src/tests/StrategyPage.test.jsx`)**:
  - Verify multi-turn messages append in order, `react-markdown` renders assistant replies, and **Clear Chat** resets the feed.
