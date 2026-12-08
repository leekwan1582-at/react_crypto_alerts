/**
 * @file Single-Resource Trading Strategy CRUD & Validation Service (`/api/strategy`)
 * @description Provides strict server-side validation, IDOR-safe persistence,
 * `CUSTOM_RULE_DSL` expression sanitization, and atomic `is_default` management
 * for user-saved Gunbot Quant strategy presets.
 * @module services/strategyService
 */

const strategyRepository = require("../repositories/strategyRepository");
const backtestService = require("./backtestService");

const VALID_TIMEFRAMES = ["15m", "1h", "4h", "1d", "1w"];
const VALID_STRATEGY_CODES = new Set(
  backtestService.STRATEGIES_CATALOG.map((s) => s.code)
);
const indicatorService = require("./indicatorService");
const FLAT_DSL_IDENTIFIERS = new Set([
  "close", "open", "high", "low", "volume",
  "rsi", "ema20", "ema50", "sma50", "sma200",
  "bb_upper", "bb_middle", "bb_lower", "macd_hist", "atr",
]);
const DSL_TOKEN_REGEX = /^[a-zA-Z0-9_.,()\s<>=&|!-]+$/;

/**
 * Strips HTML tags and trims a strategy name.
 *
 * @param {string} rawName
 * @returns {string}
 */
function sanitizeStrategyName(rawName) {
  return String(rawName ?? "")
    .replace(/<[^>]*>/g, "")
    .trim();
}

/**
 * Validates `CUSTOM_RULE_DSL` rule expressions against whitelisted tokens.
 *
 * @param {string} ruleText
 * @param {string} fieldName
 * @returns {string|null} Error message or null if valid.
 */
function validateDslRule(ruleText, fieldName) {
  if (typeof ruleText !== "string" || ruleText.trim().length === 0) {
    return `${fieldName} must be a non-empty rule expression for CUSTOM_RULE_DSL.`;
  }
  const trimmed = ruleText.trim();
  if (trimmed.length > 255) {
    return `${fieldName} must be 255 characters or less.`;
  }
  if (!DSL_TOKEN_REGEX.test(trimmed)) {
    return `${fieldName} contains disallowed characters.`;
  }
  if (/[a-zA-Z_]\.[a-zA-Z_]/.test(trimmed) || /(^|[^=<>!])=([^=]|$)/.test(trimmed)) {
    return `${fieldName} contains disallowed property access or assignment.`;
  }

  // Validate function calls against TA-Lib registry & parameter bounds
  const fnCallRegex = /([a-zA-Z_][a-zA-Z0-9_]*)\s*\(([^)]*)\)/g;
  let match;
  while ((match = fnCallRegex.exec(trimmed)) !== null) {
    const fnName = match[1].toUpperCase();
    const meta = indicatorService.getTalibMetadata(fnName);
    if (!meta) {
      return `${fieldName} references unsupported indicator '${match[1]}'.`;
    }
    const rawArgs = match[2].trim();
    const args = rawArgs ? rawArgs.split(",").map((s) => s.trim()) : [];
    const maxArgs = Array.isArray(meta.optInputs) ? meta.optInputs.length : 0;
    if (args.length > maxArgs) {
      return `${fieldName} passes too many arguments to '${match[1]}'.`;
    }
    for (const arg of args) {
      const num = Number(arg);
      if (!Number.isFinite(num) || num <= 0 || num > 500) {
        return `${fieldName} has invalid parameter '${arg}' for '${match[1]}' (must be 1..500).`;
      }
    }
  }

  // Validate bare identifiers (excluding function names already checked)
  const strippedCalls = trimmed.replace(/([a-zA-Z_][a-zA-Z0-9_]*)\s*\([^)]*\)/g, " ");
  const bareIds = strippedCalls.match(/[a-zA-Z_][a-zA-Z0-9_]*/g) || [];
  for (const id of bareIds) {
    if (!FLAT_DSL_IDENTIFIERS.has(id)) {
      return `${fieldName} references unknown identifier '${id}'.`;
    }
  }

  return null;
}

/**
 * Validates incoming strategy payload for `POST`, `PUT`, or `PATCH`.
 *
 * @param {object} payload
 * @param {{ partial?: boolean }} [options]
 * @returns {{ valid: boolean, errors: string[], cleaned: object }}
 */
function validateStrategyPayload(payload = {}, { partial = false } = {}) {
  const errors = [];
  const cleaned = {};

  if (!partial || payload.name !== undefined) {
    const cleanName = sanitizeStrategyName(payload.name);
    if (cleanName.length < 3 || cleanName.length > 100) {
      errors.push("Strategy name must be between 3 and 100 characters.");
    } else {
      cleaned.name = cleanName;
    }
  }

  if (!partial || payload.strategy_code !== undefined) {
    const code = String(payload.strategy_code || "").trim().toUpperCase();
    if (!VALID_STRATEGY_CODES.has(code)) {
      errors.push(`Unsupported strategy_code: '${code || ""}'.`);
    } else {
      cleaned.strategy_code = code;
    }
  }

  if (!partial || payload.timeframe !== undefined) {
    const tf = payload.timeframe === undefined ? "1d" : String(payload.timeframe).trim();
    if (!VALID_TIMEFRAMES.includes(tf)) {
      errors.push(`Invalid timeframe '${tf}'. Allowed: ${VALID_TIMEFRAMES.join(", ")}.`);
    } else {
      cleaned.timeframe = tf;
    }
  }

  if (payload.params !== undefined) {
    if (payload.params === null || typeof payload.params !== "object" || Array.isArray(payload.params)) {
      errors.push("params must be a JSON object.");
    } else {
      cleaned.params = { ...payload.params };
    }
  } else if (!partial) {
    cleaned.params = {};
  }

  if (payload.is_default !== undefined) {
    cleaned.is_default = Boolean(payload.is_default);
  } else if (!partial) {
    cleaned.is_default = false;
  }

  const effectiveCode = cleaned.strategy_code;
  if (effectiveCode === "CUSTOM_RULE_DSL" && cleaned.params) {
    if (cleaned.params.entry_rule !== undefined) {
      const errEntry = validateDslRule(cleaned.params.entry_rule, "params.entry_rule");
      if (errEntry) errors.push(errEntry);
    } else if (!partial) {
      errors.push("params.entry_rule is required for CUSTOM_RULE_DSL.");
    }
    if (cleaned.params.exit_rule !== undefined) {
      const errExit = validateDslRule(cleaned.params.exit_rule, "params.exit_rule");
      if (errExit) errors.push(errExit);
    } else if (!partial) {
      errors.push("params.exit_rule is required for CUSTOM_RULE_DSL.");
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    cleaned,
  };
}

/**
 * Formats a `trading_strategies` DB row into the normalized API response object.
 *
 * @param {object} row
 * @returns {object}
 */
function formatStrategyRow(row) {
  let params = {};
  try {
    params = typeof row.params_json === "string"
      ? JSON.parse(row.params_json || "{}")
      : row.params_json || {};
  } catch {
    params = {};
  }

  return {
    id: row.id,
    user_id: row.user_id,
    name: row.name,
    strategy_code: row.strategy_code,
    timeframe: row.timeframe,
    params,
    is_default: Boolean(row.is_default),
    created_at: row.created_at,
    updated_at: row.updated_at || row.created_at,
  };
}

/**
 * Lists strategies for a user with optional `strategy_code`, `timeframe`, and `search` filters.
 */
async function listStrategies(userId, filters = {}) {
  const repoFilters = {};
  if (filters.strategy_code) {
    repoFilters.strategy_code = String(filters.strategy_code).trim().toUpperCase();
  }
  if (filters.timeframe && VALID_TIMEFRAMES.includes(filters.timeframe)) {
    repoFilters.timeframe = filters.timeframe;
  }
  if (filters.search) {
    repoFilters.search = String(filters.search).trim();
  }

  const rows = await strategyRepository.listByUser(userId, repoFilters);
  return rows.map(formatStrategyRow);
}

/**
 * Fetches a single strategy owned by `userId`.
 */
async function getStrategyById(userId, strategyId) {
  const row = await strategyRepository.findByIdAndUser(userId, strategyId);
  if (!row) return null;
  return formatStrategyRow(row);
}

/**
 * Creates a new strategy for `userId`.
 */
async function createStrategy(userId, cleaned) {
  if (cleaned.is_default) {
    await strategyRepository.clearDefaultForUser(userId);
  }

  const id = await strategyRepository.createStrategyRecord({
    userId,
    name: cleaned.name,
    strategyCode: cleaned.strategy_code,
    timeframe: cleaned.timeframe,
    paramsJson: JSON.stringify(cleaned.params || {}),
    isDefault: Boolean(cleaned.is_default),
  });

  const now = new Date().toISOString();
  return {
    id,
    user_id: userId,
    name: cleaned.name,
    strategy_code: cleaned.strategy_code,
    timeframe: cleaned.timeframe,
    params: cleaned.params || {},
    is_default: Boolean(cleaned.is_default),
    created_at: now,
    updated_at: now,
  };
}

/**
 * Full `PUT` update of an existing strategy owned by `userId`.
 */
async function updateStrategy(userId, strategyId, cleaned) {
  const existing = await getStrategyById(userId, strategyId);
  if (!existing) return null;

  if (cleaned.is_default) {
    await strategyRepository.clearDefaultForUser(userId, strategyId);
  }

  await strategyRepository.updateStrategyRecord(userId, strategyId, {
    name: cleaned.name,
    strategyCode: cleaned.strategy_code,
    timeframe: cleaned.timeframe,
    paramsJson: JSON.stringify(cleaned.params || {}),
    isDefault: Boolean(cleaned.is_default),
  });

  return {
    ...existing,
    name: cleaned.name,
    strategy_code: cleaned.strategy_code,
    timeframe: cleaned.timeframe,
    params: cleaned.params || {},
    is_default: Boolean(cleaned.is_default),
    updated_at: new Date().toISOString(),
  };
}

/**
 * Partial `PATCH` update of an existing strategy owned by `userId`, merging `params`.
 */
async function patchStrategy(userId, strategyId, cleaned) {
  const existing = await getStrategyById(userId, strategyId);
  if (!existing) return null;

  const nextName = cleaned.name !== undefined ? cleaned.name : existing.name;
  const nextCode = cleaned.strategy_code !== undefined ? cleaned.strategy_code : existing.strategy_code;
  const nextTf = cleaned.timeframe !== undefined ? cleaned.timeframe : existing.timeframe;
  const nextDefault = cleaned.is_default !== undefined ? cleaned.is_default : existing.is_default;
  const mergedParams = cleaned.params !== undefined
    ? { ...existing.params, ...cleaned.params }
    : existing.params;

  if (nextCode === "CUSTOM_RULE_DSL") {
    const errEntry = validateDslRule(mergedParams.entry_rule, "params.entry_rule");
    if (errEntry) {
      const err = new Error(errEntry);
      err.status = 400;
      throw err;
    }
    const errExit = validateDslRule(mergedParams.exit_rule, "params.exit_rule");
    if (errExit) {
      const err = new Error(errExit);
      err.status = 400;
      throw err;
    }
  }

  if (nextDefault) {
    await strategyRepository.clearDefaultForUser(userId, strategyId);
  }

  await strategyRepository.updateStrategyRecord(userId, strategyId, {
    name: nextName,
    strategyCode: nextCode,
    timeframe: nextTf,
    paramsJson: JSON.stringify(mergedParams),
    isDefault: Boolean(nextDefault),
  });

  return {
    ...existing,
    name: nextName,
    strategy_code: nextCode,
    timeframe: nextTf,
    params: mergedParams,
    is_default: Boolean(nextDefault),
    updated_at: new Date().toISOString(),
  };
}

/**
 * Deletes a single strategy owned by `userId`.
 */
async function deleteStrategy(userId, strategyId) {
  return strategyRepository.deleteByIdAndUser(userId, strategyId);
}

module.exports = {
  VALID_TIMEFRAMES,
  VALID_STRATEGY_CODES,
  validateStrategyPayload,
  formatStrategyRow,
  listStrategies,
  getStrategyById,
  createStrategy,
  updateStrategy,
  patchStrategy,
  deleteStrategy,
};
