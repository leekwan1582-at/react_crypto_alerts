/**
 * @file Strategy AI Chat Service (Service Layer)
 * @description Manages IDOR-safe conversation/message persistence and
 * multi-turn history windowing for `strategyAgentLoop`.
 * @module services/strategyChatService
 */

const chatRepository = require("../repositories/strategyChatRepository");
const { runStrategyAgent } = require("./strategyAgentLoop");

function safeJsonParse(raw) {
  if (!raw) return null;
  if (typeof raw === "object") return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function formatMessageRow(row) {
  return {
    id: row.id,
    conversation_id: row.conversation_id,
    role: row.role,
    content: row.content,
    model: row.model || null,
    provider: row.provider || null,
    timings: safeJsonParse(row.timings_json),
    trace: safeJsonParse(row.trace_json),
    draftStrategy: safeJsonParse(row.draft_strategy_json),
    draftAlert: safeJsonParse(row.draft_alert_json),
    created_at: row.created_at,
  };
}

async function listConversations(userId) {
  return chatRepository.listConversationsByUser(userId);
}

async function getConversationMessages(userId, conversationId) {
  const conv = await chatRepository.findConversationByIdAndUser(
    userId,
    conversationId
  );
  if (!conv) return null;
  const rows = await chatRepository.listMessagesByConversation(conv.id);
  return {
    conversation: conv,
    messages: rows.map(formatMessageRow),
  };
}

async function deleteConversation(userId, conversationId) {
  return chatRepository.deleteConversationByIdAndUser(userId, conversationId);
}

async function sendChatMessage({
  userId,
  conversationId = null,
  prompt,
  currentStrategy = null,
  maxSteps = 6,
  timeoutS = 90,
}) {
  let conv = null;
  if (conversationId) {
    conv = await chatRepository.findConversationByIdAndUser(
      userId,
      Number(conversationId)
    );
    if (!conv) {
      const err = new Error("Conversation not found.");
      err.status = 404;
      throw err;
    }
  } else {
    const title = prompt.slice(0, 80) || "New Strategy Chat";
    conv = await chatRepository.createConversation(userId, title);
  }

  const existingRows = await chatRepository.listMessagesByConversation(conv.id);
  const history = existingRows.slice(-10).map((r) => ({
    role: r.role,
    content: r.content,
  }));

  await chatRepository.insertMessage({
    conversationId: conv.id,
    role: "user",
    content: prompt,
  });

  const agentResult = await runStrategyAgent({
    userId,
    prompt,
    history,
    currentStrategy,
    maxSteps,
    timeoutS,
  });

  await chatRepository.insertMessage({
    conversationId: conv.id,
    role: "assistant",
    content: agentResult.answer,
    model: agentResult.model || null,
    provider: agentResult.provider || null,
    timingsJson: agentResult.timings ? JSON.stringify(agentResult.timings) : null,
    traceJson: agentResult.trace ? JSON.stringify(agentResult.trace) : null,
    draftStrategyJson: agentResult.draftStrategy
      ? JSON.stringify(agentResult.draftStrategy)
      : null,
    draftAlertJson: agentResult.draftAlert
      ? JSON.stringify(agentResult.draftAlert)
      : null,
  });

  await chatRepository.touchConversation(conv.id);

  return {
    conversation_id: conv.id,
    conversation_title: conv.title,
    ...agentResult,
  };
}

module.exports = {
  listConversations,
  getConversationMessages,
  deleteConversation,
  sendChatMessage,
};
