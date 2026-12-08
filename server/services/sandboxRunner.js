/**
 * @file Isolated Sandbox Runner
 * @description Executes whitelisted custom indicator formulas inside a short-lived
 * `worker_threads` Worker + `vm.createContext(Object.create(null))` with strict
 * timeout and memory limits.
 * @module services/sandboxRunner
 */

const { Worker } = require("node:worker_threads");

const WORKER_SCRIPT = `
const { parentPort, workerData } = require("node:worker_threads");
const vm = require("node:vm");

try {
  const { formulaCode, candles, params } = workerData;
  const sandbox = Object.create(null);
  sandbox.candles = candles;
  sandbox.params = params;
  sandbox.Math = Math;
  sandbox.Number = Number;
  sandbox.Array = Array;

  const context = vm.createContext(sandbox);
  const wrapped = "(function(candles, params) {\\n" + formulaCode + "\\n})(candles, params)";
  const result = vm.runInContext(wrapped, context, { timeout: 90 });

  if (!Array.isArray(result)) {
    parentPort.postMessage({ ok: false, error: "Formula must return an array." });
  } else {
    const normalized = result.map((v) =>
      typeof v === "number" && Number.isFinite(v) ? v : null
    );
    parentPort.postMessage({ ok: true, values: normalized });
  }
} catch (err) {
  parentPort.postMessage({ ok: false, error: err && err.message ? err.message : String(err) });
}
`;

/**
 * Runs an indicator formula in an isolated worker_threads + vm sandbox.
 *
 * @param {string} formulaCode
 * @param {Array<object>} candles
 * @param {object} [params={}]
 * @param {number} [timeoutMs=100]
 * @returns {Promise<Array<number|null>>}
 */
function runIndicatorInSandbox(formulaCode, candles = [], params = {}, timeoutMs = 100) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(WORKER_SCRIPT, {
      eval: true,
      workerData: { formulaCode, candles, params },
      resourceLimits: { maxOldGenerationSizeMb: 32 },
    });

    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      worker.terminate();
      reject(new Error(`Indicator sandbox timed out after ${timeoutMs}ms.`));
    }, timeoutMs);

    worker.on("message", (msg) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      worker.terminate();
      if (!msg?.ok) {
        reject(new Error(msg?.error || "Sandbox execution failed."));
      } else {
        resolve(msg.values);
      }
    });

    worker.on("error", (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(err);
    });

    worker.on("exit", (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (code !== 0) {
        reject(new Error(`Sandbox worker exited with code ${code}.`));
      }
    });
  });
}

module.exports = {
  runIndicatorInSandbox,
};
