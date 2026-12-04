/**
 * @file Notification Repository ("The Vault")
 * @description Encapsulates all raw SQL queries for `user_notification_preferences`,
 * `notification_log`, and notification-related `alert_events`.
 * @module repositories/notificationRepository
 */

const pool = require("../config/db");

/**
 * Fetch notification preferences for a user.
 * @param {number} userId
 * @returns {Promise<Object|null>}
 */
async function findUserPreferences(userId) {
  const [rows] = await pool.query(
    "SELECT * FROM user_notification_preferences WHERE user_id = ?",
    [userId]
  );
  return rows[0] || null;
}

/**
 * Insert a SUPPRESSED notification log entry.
 * @param {Object} params
 * @returns {Promise<void>}
 */
async function logSuppressed({ alertId, userId, channel, encryptedTarget, messagePayload }) {
  await pool.query(
    `INSERT INTO notification_log 
     (alert_id, user_id, channel, recipient_target, status, attempt_count, message_payload, last_error) 
     VALUES (?, ?, ?, ?, 'SUPPRESSED', 0, ?, 'Suppressed by user Quiet Hours schedule')`,
    [alertId, userId, channel, encryptedTarget, messagePayload]
  );
}

/**
 * Insert a notification delivery attempt into `notification_log`.
 * @param {Object} params
 * @returns {Promise<number>} Inserted log ID.
 */
async function logDeliveryAttempt({
  alertId,
  userId,
  channel,
  encryptedTarget,
  status,
  maxAttempts,
  nextRetryAt,
  lastError,
  messagePayload,
  sentAt,
}) {
  const [result] = await pool.query(
    `INSERT INTO notification_log 
     (alert_id, user_id, channel, recipient_target, status, attempt_count, max_attempts, next_retry_at, last_error, message_payload, sent_at)
     VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?)`,
    [
      alertId,
      userId,
      channel,
      encryptedTarget,
      status,
      maxAttempts,
      nextRetryAt,
      lastError,
      messagePayload,
      sentAt,
    ]
  );
  return result.insertId;
}

/**
 * Record a notification audit event in `alert_events`.
 * @param {Object} params
 * @returns {Promise<void>}
 */
async function logAuditEvent({ alertId, eventType, priceAtEvent, metricValue, message }) {
  await pool.query(
    "INSERT INTO alert_events (alert_id, event_type, price_at_event, metric_value, message) VALUES (?, ?, ?, ?, ?)",
    [alertId, eventType, priceAtEvent, metricValue, message]
  );
}

/**
 * Fetch pending notification retries eligible for re-dispatch.
 * @param {number} [limit=20]
 * @returns {Promise<Array<Object>>}
 */
async function findPendingRetries(limit = 20) {
  const [rows] = await pool.query(
    `SELECT nl.*, u.username 
     FROM notification_log nl
     JOIN users u ON nl.user_id = u.id
     WHERE nl.status IN ('FAILED', 'RETRYING') 
       AND nl.attempt_count < nl.max_attempts
       AND (nl.next_retry_at IS NULL OR nl.next_retry_at <= NOW())
     LIMIT ?`,
    [limit]
  );
  return rows || [];
}

/**
 * Mark a notification log entry as SENT.
 * @param {number} logId
 * @param {number} attemptCount
 * @returns {Promise<void>}
 */
async function markLogSent(logId, attemptCount) {
  await pool.query(
    "UPDATE notification_log SET status = 'SENT', attempt_count = ?, sent_at = NOW(), last_error = NULL WHERE id = ?",
    [attemptCount, logId]
  );
}

/**
 * Update a failed notification log entry with retry state.
 * @param {number} logId
 * @param {Object} params
 * @returns {Promise<void>}
 */
async function markLogRetry({ logId, status, attemptCount, nextRetryAt, lastError }) {
  await pool.query(
    "UPDATE notification_log SET status = ?, attempt_count = ?, next_retry_at = ?, last_error = ? WHERE id = ?",
    [status, attemptCount, nextRetryAt, lastError, logId]
  );
}

module.exports = {
  findUserPreferences,
  logSuppressed,
  logDeliveryAttempt,
  logAuditEvent,
  findPendingRetries,
  markLogSent,
  markLogRetry,
};
