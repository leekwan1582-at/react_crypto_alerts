/**
 * @file Strategy AI Chat Repository (Data Layer)
 * @description Parameterized MySQL queries for `strategy_conversations` and `strategy_messages`.
 * @module repositories/strategyChatRepository
 */

const pool = require("../config/db");

async function listConversationsByUser(userId) {
  const [rows] = await pool.query(
    `SELECT id, user_id, title, created_at, updated_at
     FROM strategy_conversations
     WHERE user_id = ?
     ORDER BY updated_at DESC, id DESC`,
    [userId]
  );
  return rows;
}

async function findConversationByIdAndUser(userId, conversationId) {
  const [rows] = await pool.query(
    `SELECT id, user_id, title, created_at, updated_at
     FROM strategy_conversations
     WHERE id = ? AND user_id = ?`,
    [conversationId, userId]
  );
  return rows[0] || null;
}

async function createConversation(userId, title) {
  const [result] = await pool.query(
    `INSERT INTO strategy_conversations (user_id, title) VALUES (?, ?)`,
    [userId, title]
  );
  return findConversationByIdAndUser(userId, result.insertId);
}

async function touchConversation(conversationId) {
  await pool.query(
    `UPDATE strategy_conversations SET updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
    [conversationId]
  );
}

async function deleteConversationByIdAndUser(userId, conversationId) {
  const [result] = await pool.query(
    `DELETE FROM strategy_conversations WHERE id = ? AND user_id = ?`,
    [conversationId, userId]
  );
  return result.affectedRows > 0;
}

async function listMessagesByConversation(conversationId) {
  const [rows] = await pool.query(
    `SELECT id, conversation_id, role, content, model, provider,
            timings_json, trace_json, draft_strategy_json, draft_alert_json, created_at
     FROM strategy_messages
     WHERE conversation_id = ?
     ORDER BY id ASC`,
    [conversationId]
  );
  return rows;
}

async function insertMessage({
  conversationId,
  role,
  content,
  model = null,
  provider = null,
  timingsJson = null,
  traceJson = null,
  draftStrategyJson = null,
  draftAlertJson = null,
}) {
  const [result] = await pool.query(
    `INSERT INTO strategy_messages
      (conversation_id, role, content, model, provider, timings_json, trace_json, draft_strategy_json, draft_alert_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      conversationId,
      role,
      content,
      model,
      provider,
      timingsJson,
      traceJson,
      draftStrategyJson,
      draftAlertJson,
    ]
  );
  return result.insertId;
}

module.exports = {
  listConversationsByUser,
  findConversationByIdAndUser,
  createConversation,
  touchConversation,
  deleteConversationByIdAndUser,
  listMessagesByConversation,
  insertMessage,
};
