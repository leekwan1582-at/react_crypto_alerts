/**
 * @file Seed Whitelisted Indicators
 * @description Idempotently inserts default TA-Lib style indicators
 * (`mom`, `roc`, `rocp`, `rocr`, `rocr100`, `trix`, `ultosc`) into `whitelisted_indicators`.
 * Run: `node server/seed_indicators.js`
 */

require("dotenv").config({ path: require("path").join(__dirname, ".env") });
const pool = require("./config/db");

const DEFAULT_INDICATORS = [
  {
    dsl_token: "rsi",
    name: "Relative Strength Index (RSI)",
    description: "Momentum oscillator measuring speed and change of price movements",
    default_params: { period: 14 },
    formula_code: `
      const p = Math.max(1, Number(params.period || 14));
      const out = new Array(candles.length).fill(null);
      let avgGain = 0, avgLoss = 0;
      for (let i = 1; i < candles.length; i++) {
        const diff = candles[i].close - candles[i - 1].close;
        const gain = diff > 0 ? diff : 0;
        const loss = diff < 0 ? -diff : 0;
        if (i <= p) {
          avgGain += gain / p;
          avgLoss += loss / p;
          if (i === p) {
            const rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
            out[i] = avgLoss === 0 ? 100 : 100 - 100 / (1 + rs);
          }
        } else {
          avgGain = (avgGain * (p - 1) + gain) / p;
          avgLoss = (avgLoss * (p - 1) + loss) / p;
          const rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
          out[i] = avgLoss === 0 ? 100 : 100 - 100 / (1 + rs);
        }
      }
      return out;
    `,
  },
  {
    dsl_token: "ema9",
    name: "Exponential Moving Average (EMA 9)",
    description: "Fast 9-period exponential moving average",
    default_params: { period: 9 },
    formula_code: `
      const p = Math.max(1, Number(params.period || 9));
      const k = 2 / (p + 1);
      let prev = candles[0]?.close || 0;
      return candles.map((c, i) => {
        prev = i === 0 ? c.close : c.close * k + prev * (1 - k);
        return prev;
      });
    `,
  },
  {
    dsl_token: "ema50",
    name: "Exponential Moving Average (EMA 50)",
    description: "Trend-filtering 50-period exponential moving average",
    default_params: { period: 50 },
    formula_code: `
      const p = Math.max(1, Number(params.period || 50));
      const k = 2 / (p + 1);
      let prev = candles[0]?.close || 0;
      return candles.map((c, i) => {
        prev = i === 0 ? c.close : c.close * k + prev * (1 - k);
        return prev;
      });
    `,
  },
  {
    dsl_token: "sma20",
    name: "Simple Moving Average (SMA 20)",
    description: "20-period simple moving average",
    default_params: { period: 20 },
    formula_code: `
      const p = Math.max(1, Number(params.period || 20));
      return candles.map((_, i) => {
        if (i < p - 1) return null;
        let sum = 0;
        for (let j = i - p + 1; j <= i; j++) sum += candles[j].close;
        return sum / p;
      });
    `,
  },
  {
    dsl_token: "bb_upper",
    name: "Bollinger Band Upper",
    description: "Upper Bollinger Band (SMA + stdDev * mult)",
    default_params: { period: 20, mult: 2 },
    formula_code: `
      const p = Math.max(1, Number(params.period || 20));
      const mult = Number(params.mult || 2);
      return candles.map((_, i) => {
        if (i < p - 1) return null;
        let sum = 0;
        for (let j = i - p + 1; j <= i; j++) sum += candles[j].close;
        const mean = sum / p;
        let sq = 0;
        for (let j = i - p + 1; j <= i; j++) sq += (candles[j].close - mean) ** 2;
        return mean + mult * Math.sqrt(sq / p);
      });
    `,
  },
  {
    dsl_token: "bb_lower",
    name: "Bollinger Band Lower",
    description: "Lower Bollinger Band (SMA - stdDev * mult)",
    default_params: { period: 20, mult: 2 },
    formula_code: `
      const p = Math.max(1, Number(params.period || 20));
      const mult = Number(params.mult || 2);
      return candles.map((_, i) => {
        if (i < p - 1) return null;
        let sum = 0;
        for (let j = i - p + 1; j <= i; j++) sum += candles[j].close;
        const mean = sum / p;
        let sq = 0;
        for (let j = i - p + 1; j <= i; j++) sq += (candles[j].close - mean) ** 2;
        return mean - mult * Math.sqrt(sq / p);
      });
    `,
  },
  {
    dsl_token: "supertrend",
    name: "SuperTrend",
    description: "ATR-based trend-following overlay",
    default_params: { period: 10, multiplier: 3 },
    formula_code: `
      const p = Math.max(1, Number(params.period || 10));
      const mult = Number(params.multiplier || 3);
      const tr = candles.map((c, i) => {
        if (i === 0) return c.high - c.low;
        const pc = candles[i - 1].close;
        return Math.max(c.high - c.low, Math.abs(c.high - pc), Math.abs(c.low - pc));
      });
      const atr = new Array(candles.length).fill(null);
      let sum = 0;
      for (let i = 0; i < candles.length; i++) {
        sum += tr[i];
        if (i === p - 1) atr[i] = sum / p;
        else if (i >= p) atr[i] = (atr[i - 1] * (p - 1) + tr[i]) / p;
      }
      return candles.map((c, i) => {
        if (atr[i] === null) return null;
        const hl2 = (c.high + c.low) / 2;
        return c.close >= hl2 ? hl2 - mult * atr[i] : hl2 + mult * atr[i];
      });
    `,
  },
  {
    dsl_token: "mom",
    name: "Momentum (MOM)",
    description: "Price momentum: close[i] - close[i - period]",
    default_params: { period: 10 },
    formula_code: `
      const p = Math.max(1, Number(params.period || 10));
      return candles.map((c, i) => (i >= p ? c.close - candles[i - p].close : null));
    `,
  },
  {
    dsl_token: "roc",
    name: "Rate of Change (ROC)",
    description: "Percentage rate of change: ((close - prev) / prev) * 100",
    default_params: { period: 10 },
    formula_code: `
      const p = Math.max(1, Number(params.period || 10));
      return candles.map((c, i) => {
        if (i < p || !candles[i - p].close) return null;
        return ((c.close - candles[i - p].close) / candles[i - p].close) * 100;
      });
    `,
  },
  {
    dsl_token: "rocp",
    name: "Rate of Change Percentage (ROCP)",
    description: "Decimal rate of change: (close - prev) / prev",
    default_params: { period: 10 },
    formula_code: `
      const p = Math.max(1, Number(params.period || 10));
      return candles.map((c, i) => {
        if (i < p || !candles[i - p].close) return null;
        return (c.close - candles[i - p].close) / candles[i - p].close;
      });
    `,
  },
  {
    dsl_token: "rocr",
    name: "Rate of Change Ratio (ROCR)",
    description: "Price ratio: close / prev",
    default_params: { period: 10 },
    formula_code: `
      const p = Math.max(1, Number(params.period || 10));
      return candles.map((c, i) => {
        if (i < p || !candles[i - p].close) return null;
        return c.close / candles[i - p].close;
      });
    `,
  },
  {
    dsl_token: "rocr100",
    name: "Rate of Change Ratio 100-Scale (ROCR100)",
    description: "100-scaled price ratio: (close / prev) * 100",
    default_params: { period: 10 },
    formula_code: `
      const p = Math.max(1, Number(params.period || 10));
      return candles.map((c, i) => {
        if (i < p || !candles[i - p].close) return null;
        return (c.close / candles[i - p].close) * 100;
      });
    `,
  },
  {
    dsl_token: "trix",
    name: "TRIX (Triple Exponential Average)",
    description: "1-period % rate of change of a triple-smoothed EMA",
    default_params: { period: 15 },
    formula_code: `
      const p = Math.max(1, Number(params.period || 15));
      const k = 2 / (p + 1);
      const ema = (arr) => {
        const out = [];
        let prev = arr[0];
        for (let i = 0; i < arr.length; i++) {
          prev = i === 0 ? arr[0] : arr[i] * k + prev * (1 - k);
          out.push(prev);
        }
        return out;
      };
      const e1 = ema(candles.map((c) => c.close));
      const e2 = ema(e1);
      const e3 = ema(e2);
      return e3.map((v, i) => (i === 0 || !e3[i - 1] ? null : ((v - e3[i - 1]) / e3[i - 1]) * 100));
    `,
  },
  {
    dsl_token: "ultosc",
    name: "Ultimate Oscillator (ULTOSC)",
    description: "Multi-timeframe momentum oscillator (7, 14, 28)",
    default_params: { p1: 7, p2: 14, p3: 28 },
    formula_code: `
      const p1 = Math.max(1, Number(params.p1 || 7));
      const p2 = Math.max(1, Number(params.p2 || 14));
      const p3 = Math.max(1, Number(params.p3 || 28));
      const bp = candles.map((c, i) => {
        const prevClose = i > 0 ? candles[i - 1].close : c.open;
        return c.close - Math.min(c.low, prevClose);
      });
      const tr = candles.map((c, i) => {
        const prevClose = i > 0 ? candles[i - 1].close : c.open;
        return Math.max(c.high, prevClose) - Math.min(c.low, prevClose);
      });
      const sum = (arr, end, len) => {
        let s = 0;
        for (let j = end - len + 1; j <= end; j++) s += arr[j];
        return s;
      };
      return candles.map((_, i) => {
        if (i < p3 - 1) return null;
        const a1 = sum(bp, i, p1) / (sum(tr, i, p1) || 1);
        const a2 = sum(bp, i, p2) / (sum(tr, i, p2) || 1);
        const a3 = sum(bp, i, p3) / (sum(tr, i, p3) || 1);
        return (100 * (4 * a1 + 2 * a2 + a3)) / 7;
      });
    `,
  },
];

async function seedIndicators() {
  const TALIB_EXTRA_TOKENS = [
    // Overlap Studies
    "dema", "tema", "wma", "kama", "mama", "t3", "trima", "ht_trendline", "midpoint", "midprice", "sar", "sarext",
    // Momentum
    "adx", "adxr", "apo", "aroon_up", "aroon_down", "aroonosc", "bop", "cci", "cmo", "dx",
    "macd", "macd_signal", "macd_hist", "mfi", "minus_di", "minus_dm", "plus_di", "plus_dm",
    "ppo", "stoch_k", "stoch_d", "stochf_k", "stochf_d", "stochrsi_k", "stochrsi_d", "willr",
    // Volume & Volatility
    "ad", "adosc", "obv", "atr", "natr", "trange",
    // Price Transform & Cycle
    "avgprice", "medprice", "typprice", "wclprice", "ht_dcperiod", "ht_dcphase", "ht_phasor", "ht_sine", "ht_trendmode",
    // Statistics
    "beta", "correl", "linearreg", "linearreg_angle", "linearreg_intercept", "linearreg_slope", "stddev", "tsf", "var",
    // Candlestick Patterns
    "cdl2crows", "cdl3blackcrows", "cdl3inside", "cdl3linestrike", "cdl3outside", "cdl3starsinsouth",
    "cdl3whitesoldiers", "cdlabandonedbaby", "cdladvanceblock", "cdlbelthold", "cdlbreakaway",
    "cdlclosingmarubozu", "cdlconcealbabyswall", "cdlcounterattack", "cdldarkcloudcover", "cdldoji",
    "cdldojistar", "cdldragonflydoji", "cdlengulfing", "cdleveningdojistar", "cdleveningstar",
    "cdlgapsidesidewhite", "cdlgravestonedoji", "cdlhammer", "cdlhangingman", "cdlharami",
    "cdlharamicross", "cdlhighwave", "cdlhikkake", "cdlhikkakemod", "cdlhomingpigeon",
    "cdlidentical3crows", "cdlinneck", "cdlinvertedhammer", "cdlkicking", "cdlkickingbylength",
    "cdlladderbottom", "cdllongleggeddoji", "cdllongline", "cdlmarubozu", "cdlmatchinglow",
    "cdlmathold", "cdlmorningdojistar", "cdlmorningstar", "cdlonneck", "cdlpiercing",
    "cdlrickshawman", "cdlrisefall3methods", "cdlseparatinglines", "cdlshootingstar", "cdlshortline",
    "cdlspinningtop", "cdlstalledpattern", "cdlsticksandwich", "cdltakuri", "cdltasukigap",
    "cdlthrusting", "cdltristar", "cdlunique3river", "cdlupsidegap2crows", "cdlxsidegap3methods",
  ];

  const existingTokens = new Set(DEFAULT_INDICATORS.map((i) => i.dsl_token));
  const ALL_INDICATORS = [
    ...DEFAULT_INDICATORS.map((ind) => ({
      ...ind,
      engine: ind.dsl_token === "supertrend" ? "sandbox" : "talib",
    })),
    ...TALIB_EXTRA_TOKENS.filter((t) => !existingTokens.has(t)).map((token) => ({
      dsl_token: token,
      name: `TA-Lib ${token.toUpperCase()}`,
      description: `TA-Lib indicator (${token.toUpperCase()})`,
      engine: "talib",
      default_params: { period: 14 },
      formula_code: null,
    })),
  ];

  const [users] = await pool.query(
    "SELECT id FROM users ORDER BY (role = 'ADMIN') DESC, id ASC LIMIT 1"
  );
  if (!users.length) {
    throw new Error("No users found in database. Run `npm run seed` first.");
  }
  const createdBy = users[0].id;

  for (const ind of ALL_INDICATORS) {
    await pool.query(
      `INSERT INTO whitelisted_indicators
        (dsl_token, name, description, engine, formula_code, default_params_json, is_active, created_by)
       VALUES (?, ?, ?, ?, ?, ?, TRUE, ?)
       ON DUPLICATE KEY UPDATE
         name = VALUES(name),
         description = VALUES(description),
         engine = VALUES(engine),
         formula_code = VALUES(formula_code),
         default_params_json = VALUES(default_params_json),
         is_active = TRUE`,
      [
        ind.dsl_token,
        ind.name,
        ind.description,
        ind.engine || "sandbox",
        ind.formula_code ? ind.formula_code.trim() : null,
        JSON.stringify(ind.default_params),
        createdBy,
      ]
    );
    console.log(`Seeded indicator: ${ind.dsl_token}`);
  }
}

seedIndicators()
  .then(async () => {
    await pool.end();
    console.log("Done seeding whitelisted indicators.");
    process.exit(0);
  })
  .catch(async (err) => {
    console.error("Failed to seed indicators:", err.message);
    await pool.end();
    process.exit(1);
  });
