/**
 * @file Whitelisted Indicator Repository
 * @description Parameterized MySQL queries for `whitelisted_indicators`.
 * @module repositories/indicatorRepository
 */

const pool = require("../config/db");

async function listActive() {
  const [rows] = await pool.query(
    `SELECT id, dsl_token, name, description, engine, formula_code, default_params_json, is_active, created_by, created_at, updated_at
     FROM whitelisted_indicators
     WHERE is_active = TRUE
     ORDER BY dsl_token ASC`
  );
  return rows;
}

async function listAll() {
  const [rows] = await pool.query(
    `SELECT id, dsl_token, name, description, engine, formula_code, default_params_json, is_active, created_by, created_at, updated_at
     FROM whitelisted_indicators
     ORDER BY dsl_token ASC`
  );
  return rows;
}

async function findById(id) {
  const [rows] = await pool.query(
    `SELECT id, dsl_token, name, description, engine, formula_code, default_params_json, is_active, created_by, created_at, updated_at
     FROM whitelisted_indicators
     WHERE id = ?`,
    [id]
  );
  return rows[0] || null;
}

async function findByToken(dslToken) {
  const [rows] = await pool.query(
    `SELECT id, dsl_token, name, description, engine, formula_code, default_params_json, is_active, created_by, created_at, updated_at
     FROM whitelisted_indicators
     WHERE dsl_token = ?`,
    [dslToken]
  );
  return rows[0] || null;
}

async function createIndicator({
  dslToken,
  name,
  description,
  engine = "sandbox",
  formulaCode,
  defaultParamsJson,
  isActive,
  createdBy,
}) {
  const [result] = await pool.query(
    `INSERT INTO whitelisted_indicators
      (dsl_token, name, description, engine, formula_code, default_params_json, is_active, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      dslToken,
      name,
      description || null,
      engine,
      formulaCode || null,
      defaultParamsJson,
      Boolean(isActive),
      createdBy,
    ]
  );
  return findById(result.insertId);
}

async function updateIndicator(
  id,
  { dslToken, name, description, engine = "sandbox", formulaCode, defaultParamsJson, isActive }
) {
  const [result] = await pool.query(
    `UPDATE whitelisted_indicators
     SET dsl_token = ?, name = ?, description = ?, engine = ?, formula_code = ?, default_params_json = ?, is_active = ?
     WHERE id = ?`,
    [
      dslToken,
      name,
      description || null,
      engine,
      formulaCode || null,
      defaultParamsJson,
      Boolean(isActive),
      id,
    ]
  );
  if (result.affectedRows === 0) return null;
  return findById(id);
}

async function deleteById(id) {
  const [result] = await pool.query(
    "DELETE FROM whitelisted_indicators WHERE id = ?",
    [id]
  );
  return result.affectedRows > 0;
}

module.exports = {
  listActive,
  listAll,
  findById,
  findByToken,
  createIndicator,
  updateIndicator,
  deleteById,
};
