/**
 * @file Strategy Agent Tools
 * @description OpenAI-format tool definitions and executor for the `/strategy`
 * AI agent loop. Enforces IDOR-safe user scoping and `strategyService` validation.
 * @module services/strategyAgentTools
 */

const backtestService = require("./backtestService");
const strategyService = require("./strategyService");
const indicatorService = require("./indicatorService");

const OPENAI_TOOLS = [
  {
    type: "function",
    function: {
      name: "list_talib_indicators",
      description:
        "List available TA-Lib indicators for CUSTOM_RULE_DSL or inspect a specific indicator's parameters.",
      parameters: {
        type: "object",
        properties: {
          search: {
            type: "string",
            description: "Optional substring filter (e.g. 'MOM', 'ROC', 'EMA').",
          },
          name: {
            type: "string",
            description: "Optional exact indicator name (e.g. 'ULTOSC') to return parameter metadata.",
          },
        },
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "list_strategy_catalog",
      description:
        "List available Gunbot Quant strategy codes, their groups, and parameter schemas.",
      parameters: {
        type: "object",
        properties: {
          search: {
            type: "string",
            description: "Optional keyword to filter strategy code or name.",
          },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "list_user_strategies",
      description:
        "List the authenticated user's saved strategy presets from the database.",
      parameters: {
        type: "object",
        properties: {
          search: {
            type: "string",
            description: "Optional search string for strategy name or code.",
          },
          timeframe: {
            type: "string",
            enum: ["15m", "1h", "4h", "1d", "1w"],
            description: "Optional timeframe filter.",
          },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "validate_strategy_draft",
      description:
        "Validate a proposed strategy preset (including CUSTOM_RULE_DSL rules) before returning it as a draft.",
      parameters: {
        type: "object",
        required: ["name", "strategy_code", "timeframe", "params"],
        properties: {
          name: {
            type: "string",
            description: "Strategy preset name (3-100 characters).",
          },
          strategy_code: {
            type: "string",
            description: "Valid Gunbot Quant strategy_code from the catalog.",
          },
          timeframe: {
            type: "string",
            enum: ["15m", "1h", "4h", "1d", "1w"],
          },
          params: {
            type: "object",
            description: "Strategy parameter key-value pairs.",
          },
          is_default: {
            type: "boolean",
            description: "Whether to mark as default strategy.",
          },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "run_quick_backtest",
      description:
        "Run a quick historical backtest simulation for a strategy configuration and return summary performance metrics.",
      parameters: {
        type: "object",
        required: ["strategy_code", "timeframe"],
        properties: {
          strategy_code: {
            type: "string",
            description: "Valid Gunbot Quant strategy_code.",
          },
          timeframe: {
            type: "string",
            enum: ["15m", "1h", "4h", "1d", "1w"],
          },
          symbol: {
            type: "string",
            description: "Trading pair symbol, e.g. 'BTC/USDT' (default).",
          },
          params: {
            type: "object",
            description: "Optional strategy parameter overrides.",
          },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "list_talib_indicators",
      description:
        "List all supported CUSTOM_RULE_DSL indicator tokens (built-in + admin-whitelisted indicators).",
      parameters: {
        type: "object",
        properties: {},
      },
    },
  },
  {
    type: "function",
    function: {
      name: "create_alert_draft",
      description:
        "Draft a live price/indicator alert configuration for the user to review and deploy.",
      parameters: {
        type: "object",
        required: ["symbol", "condition", "target_price"],
        properties: {
          symbol: {
            type: "string",
            description: "Trading pair symbol, e.g. 'BTC/USDT'.",
          },
          condition: {
            type: "string",
            enum: ["ABOVE", "BELOW"],
            description: "Trigger condition.",
          },
          target_price: {
            type: "number",
            description: "Target price threshold.",
          },
          note: {
            type: "string",
            description: "Optional note or strategy reference.",
          },
        },
      },
    },
  },
];

/**
 * Executes a named strategy agent tool.
 *
 * @param {string} name
 * @param {object} args
 * @param {{ userId: number, signal?: AbortSignal }} context
 * @returns {Promise<{ ok: boolean, data?: any, error?: string, draftStrategy?: object }>}
 */
async function executeTool(name, args = {}, context = {}) {
  if (context.signal?.aborted) {
    const err = new Error("Aborted");
    err.name = "AbortError";
    throw err;
  }

  switch (name) {
    case "list_strategy_catalog": {
      const q = String(args.search || "").trim().toLowerCase();
      const catalog = backtestService.STRATEGIES_CATALOG.filter((s) => {
        if (!q) return true;
        return (
          String(s.code || "").toLowerCase().includes(q) ||
          String(s.name || "").toLowerCase().includes(q) ||
          String(s.group || "").toLowerCase().includes(q)
        );
      }).map((s) => ({
        code: s.code,
        name: s.name,
        group: s.group,
        description: s.description,
        defaultParams: s.defaultParams || {},
      }));
      return { ok: true, data: { count: catalog.length, strategies: catalog } };
    }

    case "list_user_strategies": {
      const strategies = await strategyService.listStrategies(context.userId, {
        search: args.search,
        timeframe: args.timeframe,
      });
      return {
        ok: true,
        data: { count: strategies.length, strategies },
      };
    }

    case "validate_strategy_draft": {
      const rawName = String(args.name || "").trim();
      const nameWithAiSuffix = rawName
        ? rawName.endsWith("-AI")
          ? rawName
          : `${rawName}-AI`
        : rawName;
      const code = String(args.strategy_code || "").trim().toUpperCase();
      const catalogEntry = backtestService.STRATEGIES_CATALOG.find(
        (s) => s.code === code
      );
      const mergedParams = {
        ...(catalogEntry?.defaultParams || {}),
        ...(args.params && typeof args.params === "object" ? args.params : {}),
      };

      const validation = strategyService.validateStrategyPayload(
        {
          ...args,
          name: nameWithAiSuffix,
          strategy_code: code,
          params: mergedParams,
        },
        { partial: false }
      );
      if (!validation.valid) {
        return {
          ok: false,
          error: validation.errors.join(" "),
          data: { valid: false, errors: validation.errors },
        };
      }
      return {
        ok: true,
        data: { valid: true, cleaned: validation.cleaned },
        draftStrategy: validation.cleaned,
      };
    }

    case "run_quick_backtest": {
      const code = String(args.strategy_code || "").trim().toUpperCase();
      const timeframe = String(args.timeframe || "4h").trim();
      const symbol = String(args.symbol || "BTC/USDT").trim().toUpperCase();
      const catalogEntry = backtestService.STRATEGIES_CATALOG.find(
        (s) => s.code === code
      );
      if (!catalogEntry) {
        return { ok: false, error: `Unsupported strategy_code: '${code}'.` };
      }
      const mergedParams = {
        ...(catalogEntry.defaultParams || {}),
        ...(args.params && typeof args.params === "object" ? args.params : {}),
      };

      const btResult = backtestService.simulateSingleAssetBacktest(
        {
          strategy_code: code,
          timeframe,
          params: mergedParams,
        },
        { symbol }
      );
      const summary = btResult?.summary || btResult?.metrics || btResult || {};
      return {
        ok: true,
        data: {
          symbol,
          strategy_code: code,
          timeframe,
          summary: {
            totalReturnPct: summary.totalReturnPct ?? summary.total_return_pct ?? null,
            winRate: summary.winRate ?? summary.win_rate ?? null,
            maxDrawdownPct: summary.maxDrawdownPct ?? summary.max_drawdown_pct ?? null,
            sharpeRatio: summary.sharpeRatio ?? summary.sharpe_ratio ?? null,
            totalTrades: summary.totalTrades ?? summary.total_trades ?? null,
          },
        },
      };
    }

    case "list_talib_indicators": {
      const builtin = [
        { dsl_token: "rsi", name: "RSI (14)", source: "builtin" },
        { dsl_token: "ema9", name: "EMA (9)", source: "builtin" },
        { dsl_token: "ema50", name: "EMA (50)", source: "builtin" },
        { dsl_token: "bb_lower", name: "Bollinger Band Lower", source: "builtin" },
        { dsl_token: "bb_upper", name: "Bollinger Band Upper", source: "builtin" },
        { dsl_token: "close", name: "Close Price", source: "builtin" },
      ];
      let whitelisted = [];
      try {
        const indicatorCrudService = require("./indicatorCrudService");
        const rows = await indicatorCrudService.listIndicators({ includeInactive: false });
        whitelisted = rows.map((r) => ({
          dsl_token: r.dsl_token,
          name: r.name,
          description: r.description,
          default_params: r.default_params,
          source: "whitelisted",
        }));
      } catch {
        whitelisted = [];
      }
      return {
        ok: true,
        data: {
          count: builtin.length + whitelisted.length,
          indicators: [...builtin, ...whitelisted],
        },
      };
    }

    case "create_alert_draft": {
      const symbol = String(args.symbol || "").trim().toUpperCase();
      const condition = String(args.condition || "").trim().toUpperCase();
      const targetPrice = Number(args.target_price);
      if (!symbol || !["ABOVE", "BELOW"].includes(condition) || !Number.isFinite(targetPrice) || targetPrice <= 0) {
        return {
          ok: false,
          error: "Invalid alert draft: require valid symbol, condition (ABOVE|BELOW), and positive target_price.",
        };
      }
      const draftAlert = {
        symbol,
        condition,
        target_price: targetPrice,
        note: args.note ? String(args.note).trim() : "",
      };
      return {
        ok: true,
        data: { valid: true, draftAlert },
        draftAlert,
      };
    }

    case "list_talib_indicators": {
      const exactName = args.name ? String(args.name).trim().toUpperCase() : "";
      if (exactName) {
        const meta = indicatorService.getTalibMetadata(exactName);
        if (!meta) {
          return { ok: false, error: `Unknown TA-Lib indicator: '${exactName}'.` };
        }
        return {
          ok: true,
          data: {
            name: meta.name,
            group: meta.group,
            hint: meta.hint,
            inputs: meta.inputs,
            optInputs: (meta.optInputs || []).map((o) => ({
              name: o.name,
              displayName: o.displayName,
              defaultValue: o.defaultValue,
            })),
          },
        };
      }
      const term = String(args.search || "").trim().toUpperCase();
      const all = indicatorService.listTalibIndicators();
      const filtered = term ? all.filter((n) => n.includes(term)) : all;
      return {
        ok: true,
        data: {
          total: all.length,
          count: filtered.length,
          indicators: filtered,
        },
      };
    }

    default:
      return { ok: false, error: `Unknown tool: ${name}` };
  }
}

module.exports = {
  OPENAI_TOOLS,
  executeTool,
};
