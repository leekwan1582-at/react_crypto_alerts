/**
 * @file Watchlist Repository ("The Vault")
 * @description Encapsulates all raw SQL queries for `user_watchlist` and default watchlist assets.
 * @module repositories/watchlistRepository
 */

const pool = require("../config/db");

/**
 * Fetch default asset IDs for seeding a new user's watchlist.
 * @returns {Promise<Array<{ id: number }>>}
 */
async function findDefaultWatchlistAssets() {
  const [rows] = await pool.query(
    "SELECT id FROM assets WHERE symbol IN ('BTC/USDT', 'ETH/USDT', 'SOL/USDT')"
  );
  return rows;
}

/**
 * Insert an asset into a user's watchlist (ignoring duplicates).
 * @param {number} userId
 * @param {number} assetId
 * @param {number} sortOrder
 * @returns {Promise<void>}
 */
async function addWatchlistItem(userId, assetId, sortOrder = 0) {
  await pool.query(
    "INSERT IGNORE INTO user_watchlist (user_id, asset_id, sort_order) VALUES (?, ?, ?)",
    [userId, assetId, sortOrder]
  );
}

/**
 * Remove an asset from a user's watchlist.
 * @param {number} userId
 * @param {number} assetId
 * @returns {Promise<number>} Number of affected rows.
 */
async function removeWatchlistItem(userId, assetId) {
  const [result] = await pool.query(
    "DELETE FROM user_watchlist WHERE user_id = ? AND asset_id = ?",
    [userId, assetId]
  );
  return result.affectedRows;
}

module.exports = {
  findDefaultWatchlistAssets,
  addWatchlistItem,
  removeWatchlistItem,
};
