/**
 * @file Alert Repository ("The Vault")
 * @description Encapsulates all raw SQL queries for `price_alerts` and `alert_events`.
 * @module repositories/alertRepository
 */

const pool = require("../config/db");

/**
 * Update trailing_peak_price for active trailing-stop alerts based on latest OHLCV close.
 * @returns {Promise<void>}
 */
async function updateTrailingPeaks() {
  const query = `
    UPDATE price_alerts pa
    JOIN (
      SELECT o1.asset_id, o1.exchange_id, o1.close_price
      FROM asset_ohlcv o1
      INNER JOIN (
        SELECT asset_id, exchange_id, MAX(candle_time) AS max_time
        FROM asset_ohlcv
        WHERE timeframe = '1d'
        GROUP BY asset_id, exchange_id
      ) o2 ON o1.asset_id = o2.asset_id AND o1.exchange_id = o2.exchange_id AND o1.candle_time = o2.max_time AND o1.timeframe = '1d'
    ) latest ON pa.asset_id = latest.asset_id AND pa.exchange_id = latest.exchange_id
    SET pa.trailing_peak_price = GREATEST(COALESCE(pa.trailing_peak_price, latest.close_price), latest.close_price)
    WHERE pa.is_triggered = FALSE
      AND pa.condition_type = 'PCT_DROP_FROM_HIGH'
  `;
  await pool.query(query);
}

/**
 * Find active (non-triggered) price/percentage alerts that currently meet their trigger condition.
 * @returns {Promise<Array<Object>>}
 */
async function findTriggeredPriceAlertCandidates() {
  const sql = `
    SELECT 
      pa.id, 
      pa.user_id,
      pa.target_price, 
      pa.condition_type,
      pa.percentage_threshold,
      pa.trailing_peak_price,
      pa.notification_channel,
      pa.recipient_target,
      pa.created_at,
      u.username,
      u.email,
      a.symbol, 
      a.name AS asset_name,
      a.prev_d1_close,
      e.display_name AS exchange_name,
      latest.close_price AS last_d1_close,
      CASE 
        WHEN pa.condition_type = 'ABOVE' AND latest.close_price >= pa.target_price THEN 'ABOVE'
        WHEN pa.condition_type = 'BELOW' AND latest.close_price <= pa.target_price THEN 'BELOW'
        WHEN pa.condition_type = 'PCT_CHANGE_24H' AND a.prev_d1_close > 0 AND ABS(((latest.close_price - a.prev_d1_close) / a.prev_d1_close) * 100) >= pa.percentage_threshold THEN 'PCT_CHANGE_24H'
        WHEN pa.condition_type = 'PCT_DROP_FROM_HIGH' AND pa.trailing_peak_price > 0 AND (((pa.trailing_peak_price - latest.close_price) / pa.trailing_peak_price) * 100) >= pa.percentage_threshold THEN 'PCT_DROP_FROM_HIGH'
        ELSE NULL
      END AS matched_condition
    FROM price_alerts pa
    JOIN assets a ON pa.asset_id = a.id
    JOIN exchanges e ON pa.exchange_id = e.id
    LEFT JOIN users u ON pa.user_id = u.id
    JOIN (
      SELECT o1.asset_id, o1.exchange_id, o1.close_price
      FROM asset_ohlcv o1
      INNER JOIN (
        SELECT asset_id, exchange_id, MAX(candle_time) AS max_time
        FROM asset_ohlcv
        WHERE timeframe = '1d'
        GROUP BY asset_id, exchange_id
      ) o2 ON o1.asset_id = o2.asset_id AND o1.exchange_id = o2.exchange_id AND o1.candle_time = o2.max_time AND o1.timeframe = '1d'
    ) latest ON pa.asset_id = latest.asset_id AND pa.exchange_id = latest.exchange_id
    WHERE pa.is_triggered = FALSE
      AND (
        (pa.condition_type = 'ABOVE' AND latest.close_price >= pa.target_price)
        OR (pa.condition_type = 'BELOW' AND latest.close_price <= pa.target_price)
        OR (pa.condition_type = 'PCT_CHANGE_24H' AND a.prev_d1_close > 0 AND ABS(((latest.close_price - a.prev_d1_close) / a.prev_d1_close) * 100) >= pa.percentage_threshold)
        OR (pa.condition_type = 'PCT_DROP_FROM_HIGH' AND pa.trailing_peak_price > 0 AND (((pa.trailing_peak_price - latest.close_price) / pa.trailing_peak_price) * 100) >= pa.percentage_threshold)
      )
  `;
  const [rows] = await pool.query(sql);
  return rows || [];
}

/**
 * Find active technical-indicator alerts joined with their latest OHLCV close.
 * @returns {Promise<Array<Object>>}
 */
async function findActiveIndicatorAlerts() {
  const sql = `
    SELECT 
      pa.id, pa.user_id, pa.asset_id, pa.exchange_id, pa.target_price, 
      pa.condition_type, pa.indicator_timeframe, pa.indicator_period,
      pa.notification_channel, pa.recipient_target, pa.created_at,
      u.username, u.email, a.symbol, a.name AS asset_name,
      e.display_name AS exchange_name,
      latest.close_price AS last_d1_close
    FROM price_alerts pa
    JOIN assets a ON pa.asset_id = a.id
    JOIN exchanges e ON pa.exchange_id = e.id
    LEFT JOIN users u ON pa.user_id = u.id
    JOIN (
      SELECT o1.asset_id, o1.exchange_id, o1.close_price
      FROM asset_ohlcv o1
      INNER JOIN (
        SELECT asset_id, exchange_id, MAX(candle_time) AS max_time
        FROM asset_ohlcv
        WHERE timeframe = '1d'
        GROUP BY asset_id, exchange_id
      ) o2 ON o1.asset_id = o2.asset_id AND o1.exchange_id = o2.exchange_id AND o1.candle_time = o2.max_time AND o1.timeframe = '1d'
    ) latest ON pa.asset_id = latest.asset_id AND pa.exchange_id = latest.exchange_id
    WHERE pa.is_triggered = FALSE
      AND pa.condition_type IN ('RSI_OVERSOLD', 'RSI_OVERBOUGHT', 'MACD_BULLISH', 'MACD_BEARISH', 'SMA_GOLDEN_CROSS', 'SMA_DEATH_CROSS')
  `;
  const [rows] = await pool.query(sql);
  return rows || [];
}

/**
 * Mark standard price/percentage alerts as triggered in bulk.
 * @returns {Promise<void>}
 */
async function markTriggeredPriceAlerts() {
  const query = `
    UPDATE price_alerts pa
    JOIN assets a ON pa.asset_id = a.id
    JOIN (
      SELECT o1.asset_id, o1.exchange_id, o1.close_price
      FROM asset_ohlcv o1
      INNER JOIN (
        SELECT asset_id, exchange_id, MAX(candle_time) AS max_time
        FROM asset_ohlcv
        WHERE timeframe = '1d'
        GROUP BY asset_id, exchange_id
      ) o2 ON o1.asset_id = o2.asset_id AND o1.exchange_id = o2.exchange_id AND o1.candle_time = o2.max_time AND o1.timeframe = '1d'
    ) latest ON pa.asset_id = latest.asset_id AND pa.exchange_id = latest.exchange_id
    SET pa.is_triggered = TRUE,
        pa.triggered_at = COALESCE(pa.triggered_at, NOW())
    WHERE pa.is_triggered = FALSE
      AND (
        (pa.condition_type = 'ABOVE' AND latest.close_price >= pa.target_price)
        OR (pa.condition_type = 'BELOW' AND latest.close_price <= pa.target_price)
        OR (pa.condition_type = 'PCT_CHANGE_24H' AND a.prev_d1_close > 0 AND ABS(((latest.close_price - a.prev_d1_close) / a.prev_d1_close) * 100) >= pa.percentage_threshold)
        OR (pa.condition_type = 'PCT_DROP_FROM_HIGH' AND pa.trailing_peak_price > 0 AND (((pa.trailing_peak_price - latest.close_price) / pa.trailing_peak_price) * 100) >= pa.percentage_threshold)
      )
  `;
  await pool.query(query);
}

/**
 * Mark specific alert IDs as triggered.
 * @param {Array<number>} alertIds
 * @returns {Promise<void>}
 */
async function markAlertsTriggeredByIds(alertIds) {
  if (!alertIds || alertIds.length === 0) return;
  await pool.query(
    "UPDATE price_alerts SET is_triggered = TRUE, triggered_at = COALESCE(triggered_at, NOW()) WHERE id IN (?)",
    [alertIds]
  );
}

/**
 * Bulk insert audit events into `alert_events`.
 * @param {Array<Array>} eventValues - Array of [alert_id, event_type, price_at_event, metric_value, message]
 * @returns {Promise<void>}
 */
async function insertAlertEventsBatch(eventValues) {
  if (!eventValues || eventValues.length === 0) return;
  await pool.query(
    "INSERT INTO alert_events (alert_id, event_type, price_at_event, metric_value, message) VALUES ?",
    [eventValues]
  );
}

/**
 * Count triggered vs active alerts.
 * @returns {Promise<{ triggeredAlerts: number, activeAlerts: number }>}
 */
async function countAlertsByStatus() {
  const [triggeredRows] = await pool.query(
    "SELECT COUNT(*) AS count FROM price_alerts WHERE is_triggered = TRUE"
  );
  const [activeRows] = await pool.query(
    "SELECT COUNT(*) AS count FROM price_alerts WHERE is_triggered = FALSE"
  );
  return {
    triggeredAlerts: triggeredRows[0].count,
    activeAlerts: activeRows[0].count,
  };
}

module.exports = {
  updateTrailingPeaks,
  findTriggeredPriceAlertCandidates,
  findActiveIndicatorAlerts,
  markTriggeredPriceAlerts,
  markAlertsTriggeredByIds,
  insertAlertEventsBatch,
  countAlertsByStatus,
};
