/**
 * @file Report Repository ("The Vault")
 * @description Encapsulates all raw SQL queries for `asset_analysis_reports`.
 * @module repositories/reportRepository
 */

const pool = require("../config/db");

/**
 * Persist a generated asset analysis report.
 * @param {Object} report
 * @returns {Promise<number>} Inserted report ID.
 */
async function createAnalysisReport({
  assetId,
  userId,
  overallScore,
  overallSignal,
  technicalScore,
  sentimentScore,
  riskLevel,
  supportPrice,
  resistancePrice,
  summaryText,
  metricsJson,
}) {
  const [insertResult] = await pool.query(
    `INSERT INTO asset_analysis_reports
     (asset_id, user_id, overall_score, overall_signal, technical_score, sentiment_score, risk_level, support_price, resistance_price, summary_text, metrics_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
    [
      assetId,
      userId,
      overallScore,
      overallSignal,
      technicalScore,
      sentimentScore,
      riskLevel,
      supportPrice,
      resistancePrice,
      summaryText,
      metricsJson,
    ]
  );
  return insertResult.insertId;
}

/**
 * Fetch the latest analysis report for an asset.
 * @param {number} assetId
 * @returns {Promise<Object|null>}
 */
async function findLatestByAssetId(assetId) {
  const [rows] = await pool.query(
    `SELECT r.*, a.symbol, a.name, a.last_d1_close
     FROM asset_analysis_reports r
     JOIN assets a ON r.asset_id = a.id
     WHERE r.asset_id = ?
     ORDER BY r.created_at DESC
     LIMIT 1`,
    [assetId]
  );
  return rows[0] || null;
}

module.exports = {
  createAnalysisReport,
  findLatestByAssetId,
};
