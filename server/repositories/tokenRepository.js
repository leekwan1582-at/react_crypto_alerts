/**
 * @file Token Repository ("The Vault")
 * @description Encapsulates all raw SQL queries for the `api_tokens` table.
 * @module repositories/tokenRepository
 */

const pool = require("../config/db");

/**
 * Insert a new personal access token record.
 * @param {Object} params
 * @returns {Promise<number>} Inserted token ID.
 */
async function createTokenRecord({ userId, name, prefix, tokenHash, scopes, expiresAt }) {
  const sql = `
    INSERT INTO api_tokens (user_id, name, token_prefix, token_hash, scopes, expires_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `;
  const [result] = await pool.query(sql, [userId, name, prefix, tokenHash, scopes, expiresAt]);
  return result.insertId;
}

/**
 * Find an active (non-expired) token and its owner user by token hash.
 * @param {string} tokenHash
 * @returns {Promise<Object|null>}
 */
async function findActiveByHash(tokenHash) {
  const sql = `
    SELECT t.id AS token_id, t.name AS token_name, t.scopes, t.expires_at,
           u.id, u.username, u.email, u.role
    FROM api_tokens t
    JOIN users u ON t.user_id = u.id
    WHERE t.token_hash = ?
      AND (t.expires_at IS NULL OR t.expires_at > NOW())
    LIMIT 1
  `;
  const [rows] = await pool.query(sql, [tokenHash]);
  return rows[0] || null;
}

/**
 * Update last_used_at timestamp for a token.
 * @param {number} tokenId
 * @returns {Promise<void>}
 */
async function touchLastUsed(tokenId) {
  await pool.query("UPDATE api_tokens SET last_used_at = NOW() WHERE id = ?", [tokenId]);
}

/**
 * List all tokens belonging to a user.
 * @param {number} userId
 * @returns {Promise<Array<Object>>}
 */
async function listByUserId(userId) {
  const sql = `
    SELECT id, name, token_prefix, scopes, last_used_at, expires_at, created_at
    FROM api_tokens
    WHERE user_id = ?
    ORDER BY created_at DESC
  `;
  const [rows] = await pool.query(sql, [userId]);
  return rows;
}

/**
 * Delete a token owned by a user.
 * @param {number} userId
 * @param {number} tokenId
 * @returns {Promise<number>} Affected rows.
 */
async function deleteByIdAndUser(userId, tokenId) {
  const [result] = await pool.query(
    "DELETE FROM api_tokens WHERE id = ? AND user_id = ?",
    [tokenId, userId]
  );
  return result.affectedRows;
}

module.exports = {
  createTokenRecord,
  findActiveByHash,
  touchLastUsed,
  listByUserId,
  deleteByIdAndUser,
};
