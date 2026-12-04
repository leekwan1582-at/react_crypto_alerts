/**
 * @file Strategy Repository ("The Vault")
 * @description Encapsulates all raw SQL queries for `trading_strategies`.
 * @module repositories/strategyRepository
 */

const pool = require("../config/db");

/**
 * List strategies for a user with optional pre-validated filters.
 * @param {number} userId
 * @param {Object} filters
 * @param {string} [filters.strategy_code]
 * @param {string} [filters.timeframe]
 * @param {string} [filters.search]
 * @returns {Promise<Array<Object>>}
 */
async function listByUser(userId, filters = {}) {
  let sql = `
    SELECT id, user_id, name, strategy_code, timeframe, params_json, is_default, created_at, updated_at
    FROM trading_strategies
    WHERE user_id = ?
  `;
  const params = [userId];

  if (filters.strategy_code) {
    sql += " AND strategy_code = ?";
    params.push(filters.strategy_code);
  }
  if (filters.timeframe) {
    sql += " AND timeframe = ?";
    params.push(filters.timeframe);
  }
  if (filters.search) {
    sql += " AND (name LIKE ? OR strategy_code LIKE ?)";
    const term = `%${filters.search}%`;
    params.push(term, term);
  }

  sql += " ORDER BY is_default DESC, created_at DESC";

  const [rows] = await pool.query(sql, params);
  return rows || [];
}

/**
 * Find a single strategy owned by `userId`.
 * @param {number} userId
 * @param {number} strategyId
 * @returns {Promise<Object|null>}
 */
async function findByIdAndUser(userId, strategyId) {
  const [rows] = await pool.query(
    `SELECT id, user_id, name, strategy_code, timeframe, params_json, is_default, created_at, updated_at
     FROM trading_strategies
     WHERE id = ? AND user_id = ?`,
    [strategyId, userId]
  );
  return rows[0] || null;
}

/**
 * Clear `is_default` for all strategies of a user (optionally excluding one).
 * @param {number} userId
 * @param {number|null} [excludeId=null]
 * @returns {Promise<void>}
 */
async function clearDefaultForUser(userId, excludeId = null) {
  if (excludeId !== null) {
    await pool.query(
      "UPDATE trading_strategies SET is_default = FALSE WHERE user_id = ? AND id <> ?",
      [userId, excludeId]
    );
  } else {
    await pool.query("UPDATE trading_strategies SET is_default = FALSE WHERE user_id = ?", [userId]);
  }
}

/**
 * Insert a new trading strategy.
 * @param {Object} data
 * @returns {Promise<number>} Inserted strategy ID.
 */
async function createStrategyRecord({ userId, name, strategyCode, timeframe, paramsJson, isDefault }) {
  const [result] = await pool.query(
    `INSERT INTO trading_strategies (user_id, name, strategy_code, timeframe, params_json, is_default)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [userId, name, strategyCode, timeframe, paramsJson, isDefault]
  );
  return result.insertId;
}

/**
 * Update an existing trading strategy owned by `userId`.
 * @param {number} userId
 * @param {number} strategyId
 * @param {Object} data
 * @returns {Promise<void>}
 */
async function updateStrategyRecord(userId, strategyId, { name, strategyCode, timeframe, paramsJson, isDefault }) {
  await pool.query(
    `UPDATE trading_strategies
     SET name = ?, strategy_code = ?, timeframe = ?, params_json = ?, is_default = ?
     WHERE id = ? AND user_id = ?`,
    [name, strategyCode, timeframe, paramsJson, isDefault, strategyId, userId]
  );
}

/**
 * Delete a strategy owned by `userId`.
 * @param {number} userId
 * @param {number} strategyId
 * @returns {Promise<boolean>}
 */
async function deleteByIdAndUser(userId, strategyId) {
  const [result] = await pool.query(
    "DELETE FROM trading_strategies WHERE id = ? AND user_id = ?",
    [strategyId, userId]
  );
  return Boolean(result && result.affectedRows > 0);
}

module.exports = {
  listByUser,
  findByIdAndUser,
  clearDefaultForUser,
  createStrategyRecord,
  updateStrategyRecord,
  deleteByIdAndUser,
};
