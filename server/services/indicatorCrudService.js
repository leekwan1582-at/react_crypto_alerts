/**
 * @file Whitelisted Indicator CRUD & Sandbox Validation Service
 * @description Validates `dsl_token`, `default_params`, and dry-runs `formula_code`
 * in `sandboxRunner` before persisting to `whitelisted_indicators`.
 * @module services/indicatorCrudService
 */

const indicatorRepository = require("../repositories/indicatorRepository");
const { runIndicatorInSandbox } = require("./sandboxRunner");

const DSL_TOKEN_REGEX = /^[a-z][a-z0-9_]{1,30}$/;

const SAMPLE_CANDLES = Array.from({ length: 25 }, (_, i) => ({
  time: 1700000000 + i * 3600,
  open: 100 + i,
  high: 102 + i,
  low: 99 + i,
  close: 101 + i,
  volume: 1000 + i * 10,
}));

function formatIndicatorRow(row) {
  let default_params = {};
  try {
    default_params =
      typeof row.default_params_json === "string"
        ? JSON.parse(row.default_params_json || "{}")
        : row.default_params_json || {};
  } catch {
    default_params = {};
  }
  return {
    id: row.id,
    dsl_token: row.dsl_token,
    name: row.name,
    description: row.description || "",
    engine: row.engine || "sandbox",
    formula_code: row.formula_code || "",
    default_params,
    is_active: Boolean(row.is_active),
    created_by: row.created_by,
    created_at: row.created_at,
    updated_at: row.updated_at || row.created_at,
  };
}

async function validateIndicatorPayload(payload = {}) {
  const errors = [];
  const dsl_token = String(payload.dsl_token || "").trim().toLowerCase();
  if (!DSL_TOKEN_REGEX.test(dsl_token)) {
    errors.push(
      "dsl_token must be 2-31 lowercase alphanumeric/underscore characters starting with a letter."
    );
  }

  const name = String(payload.name || "").trim();
  if (name.length < 2 || name.length > 100) {
    errors.push("name must be between 2 and 100 characters.");
  }

  const engine = String(payload.engine || "sandbox").trim().toLowerCase();
  if (!["talib", "sandbox"].includes(engine)) {
    errors.push("engine must be 'talib' or 'sandbox'.");
  }

  const formula_code = String(payload.formula_code || "").trim();
  if (engine === "sandbox" && !formula_code) {
    errors.push("formula_code is required when engine is 'sandbox'.");
  }

  let default_params = {};
  if (payload.default_params !== undefined) {
    if (
      payload.default_params === null ||
      typeof payload.default_params !== "object" ||
      Array.isArray(payload.default_params)
    ) {
      errors.push("default_params must be a JSON object.");
    } else {
      default_params = payload.default_params;
    }
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  if (engine === "sandbox") {
    try {
      const dryRun = await runIndicatorInSandbox(
        formula_code,
        SAMPLE_CANDLES,
        default_params,
        150
      );
      if (!Array.isArray(dryRun) || dryRun.length !== SAMPLE_CANDLES.length) {
        errors.push(
          `Sandbox dry-run must return an array of length ${SAMPLE_CANDLES.length} (got ${dryRun?.length}).`
        );
      }
    } catch (err) {
      errors.push(`Sandbox dry-run failed: ${err.message}`);
    }
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    errors: [],
    cleaned: {
      dslToken: dsl_token,
      name,
      description: String(payload.description || "").trim().slice(0, 255),
      engine,
      formulaCode: engine === "talib" ? null : formula_code,
      defaultParamsJson: JSON.stringify(default_params),
      isActive: payload.is_active !== undefined ? Boolean(payload.is_active) : true,
    },
  };
}

async function listIndicators({ includeInactive = false } = {}) {
  const rows = includeInactive
    ? await indicatorRepository.listAll()
    : await indicatorRepository.listActive();
  return rows.map(formatIndicatorRow);
}

async function createIndicator(userId, cleaned) {
  const row = await indicatorRepository.createIndicator({
    ...cleaned,
    createdBy: userId,
  });
  return formatIndicatorRow(row);
}

async function updateIndicator(id, cleaned) {
  const row = await indicatorRepository.updateIndicator(id, cleaned);
  return row ? formatIndicatorRow(row) : null;
}

async function deleteIndicator(id) {
  return indicatorRepository.deleteById(id);
}

async function computeWhitelistedIndicator(indicator, candles = [], params = {}) {
  const mergedParams = { ...(indicator.default_params || {}), ...params };
  if (indicator.engine === "talib") {
    const indicatorService = require("./indicatorService");
    return indicatorService.calculateTalibIndicator(
      indicator.dsl_token.toUpperCase(),
      candles,
      mergedParams
    );
  }
  return runIndicatorInSandbox(indicator.formula_code, candles, mergedParams, 150);
}

module.exports = {
  validateIndicatorPayload,
  listIndicators,
  createIndicator,
  updateIndicator,
  deleteIndicator,
  computeWhitelistedIndicator,
  formatIndicatorRow,
};
