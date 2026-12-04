/**
 * @file Asset & Market Data Repository ("The Vault")
 * @description Encapsulates all raw SQL queries for `assets`, `exchanges`, and `asset_ohlcv`.
 * @module repositories/assetRepository
 */

const pool = require("../config/db");

/**
 * List active exchanges ordered by priority.
 * @returns {Promise<Array<Object>>}
 */
async function findActiveExchanges() {
  const [rows] = await pool.query(
    "SELECT id, ccxt_id, display_name FROM exchanges WHERE is_active = TRUE ORDER BY priority_order ASC"
  );
  return rows;
}

/**
 * List all tracked assets (id and symbol).
 * @returns {Promise<Array<{ id: number, symbol: string }>>}
 */
async function findAllAssetsBasic() {
  const [rows] = await pool.query("SELECT id, symbol FROM assets");
  return rows;
}

/**
 * Fetch asset details joined with an optional exchange display name.
 * @param {number} assetId
 * @param {number} [exchangeId=1]
 * @returns {Promise<Object|null>}
 */
async function findAssetWithExchange(assetId, exchangeId = 1) {
  const [rows] = await pool.query(
    `SELECT a.id, a.symbol, a.name, a.last_d1_close, a.change_24h_pct, e.display_name AS exchange_name
     FROM assets a
     LEFT JOIN exchanges e ON e.id = ?
     WHERE a.id = ?`,
    [exchangeId, assetId]
  );
  return rows[0] || null;
}

/**
 * Find distinct timeframes stored for an asset on an exchange.
 * @param {number} assetId
 * @param {number} exchangeId
 * @returns {Promise<Array<string>>}
 */
async function findDistinctTimeframes(assetId, exchangeId) {
  const [rows] = await pool.query(
    "SELECT DISTINCT timeframe FROM asset_ohlcv WHERE asset_id = ? AND exchange_id = ?",
    [assetId, exchangeId]
  );
  return rows.map((r) => r.timeframe);
}

/**
 * Fetch the latest N daily close prices for an asset on an exchange.
 * @param {number} assetId
 * @param {number} exchangeId
 * @param {number} [limit=2]
 * @returns {Promise<Array<{ close_price: number }>>}
 */
async function findLatestDailyCloses(assetId, exchangeId, limit = 2) {
  const [rows] = await pool.query(
    `SELECT close_price
     FROM asset_ohlcv
     WHERE asset_id = ? AND exchange_id = ? AND timeframe = '1d'
     ORDER BY candle_time DESC
     LIMIT ?`,
    [assetId, exchangeId, limit]
  );
  return rows;
}

/**
 * Fetch OHLCV candles for an asset, exchange, and timeframe ordered ascending.
 * @param {number} assetId
 * @param {number} exchangeId
 * @param {string} timeframe
 * @returns {Promise<Array<Object>>}
 */
async function findCandles(assetId, exchangeId, timeframe) {
  const [rows] = await pool.query(
    `SELECT candle_time, open_price, high_price, low_price, close_price, volume
     FROM asset_ohlcv
     WHERE asset_id = ? AND exchange_id = ? AND timeframe = ?
     ORDER BY candle_time ASC`,
    [assetId, exchangeId, timeframe]
  );
  return rows;
}

/**
 * Update an asset's latest daily close, previous close, and 24h change percentage.
 * @param {number} assetId
 * @param {number} lastClose
 * @param {number|null} prevClose
 * @param {number|null} change24hPct
 * @returns {Promise<void>}
 */
async function updateAssetPriceSnapshot(assetId, lastClose, prevClose = null, change24hPct = null) {
  if (prevClose !== null && change24hPct !== null) {
    await pool.query(
      "UPDATE assets SET last_d1_close = ?, prev_d1_close = ?, change_24h_pct = ?, last_updated = NOW() WHERE id = ?",
      [lastClose, prevClose, change24hPct, assetId]
    );
  } else {
    await pool.query(
      "UPDATE assets SET last_d1_close = ?, last_updated = NOW() WHERE id = ?",
      [lastClose, assetId]
    );
  }
}

/**
 * Bulk upsert OHLCV candles into `asset_ohlcv`.
 * @param {Array<Array>} rows - Array of [asset_id, exchange_id, timeframe, candle_time, open, high, low, close, volume]
 * @param {import('mysql2/promise').Pool|import('mysql2/promise').Connection} [conn=pool]
 * @returns {Promise<void>}
 */
async function upsertOhlcvBatch(rows, conn = pool) {
  if (!rows || rows.length === 0) return;
  const sql = `
    INSERT INTO asset_ohlcv (asset_id, exchange_id, timeframe, candle_time, open_price, high_price, low_price, close_price, volume)
    VALUES ?
    ON DUPLICATE KEY UPDATE
      open_price = VALUES(open_price),
      high_price = VALUES(high_price),
      low_price = VALUES(low_price),
      close_price = VALUES(close_price),
      volume = VALUES(volume)
  `;
  await conn.query(sql, [rows]);
}

module.exports = {
  findActiveExchanges,
  findAllAssetsBasic,
  findAssetWithExchange,
  findDistinctTimeframes,
  findLatestDailyCloses,
  findCandles,
  updateAssetPriceSnapshot,
  upsertOhlcvBatch,
};
