import React, { useEffect, useState } from 'react';
import Markdown from 'react-markdown';
import { fetchStrategyAiConfig, requestStrategyAiAssist } from '../../api/cryptoAlertsApi';

const TOOL_SAMPLE_GROUPS = [
  {
    tool: 'validate_strategy_draft + run_quick_backtest',
    prompts: [
      'Create a conservative 4h BTC SuperTrend strategy preset, run a quick backtest, and validate it.',
      'Draft a CUSTOM_RULE_DSL strategy: buy when RSI < 30 and price > EMA 50, sell when RSI > 70 on 1h.',
    ],
  },
  {
    tool: 'list_user_strategies',
    prompts: [
      'Audit my saved strategies, highlight any duplicates, and recommend which one to set as default.',
      'List my saved 15m and 1h strategies and summarize their parameters.',
    ],
  },
  {
    tool: 'list_talib_indicators',
    prompts: [
      'List available TA-Lib momentum indicators (like MOM, ROC, ULTOSC) and show their parameters.',
      'Check the parameters for TA-Lib ULTOSC and ADX, then draft a CUSTOM_RULE_DSL strategy using them.',
    ],
  },
  {
    tool: 'list_strategy_catalog',
    prompts: [
      'Show me available Bollinger Bands or Grid strategies from the catalog.',
      'List all Momentum & Trend Scalpers strategies and their default parameters.',
    ],
  },
  {
    tool: 'run_quick_backtest',
    prompts: [
      'Run a quick backtest for SPOT_GRID_ADVANCED on ETH/USDT 4h and report win rate and max drawdown.',
    ],
  },
  {
    tool: 'create_alert_draft',
    prompts: [
      'Draft a live BTC/USDT ABOVE 95000 alert for my breakout strategy.',
      'Draft a SOL/USDT BELOW 140 alert to watch support.',
    ],
  },
];

const DEFAULT_PROMPT = TOOL_SAMPLE_GROUPS[0].prompts[0];

export default function StrategyAiRunnerPanel({
  currentStrategy,
  onApplyDraft,
  onClose,
}) {
  const [prompt, setPrompt] = useState(DEFAULT_PROMPT);
  const [maxSteps, setMaxSteps] = useState(6);
  const [timeoutS, setTimeoutS] = useState(90);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);

  const actualMessageSent = currentStrategy
    ? `${prompt.trim()}\n\n**[Currently Selected Strategy Context]**\n\`\`\`json\n${JSON.stringify(currentStrategy, null, 2)}\n\`\`\``
    : prompt.trim();

  const handleRun = async () => {
    const trimmed = prompt.trim();
    if (!trimmed) {
      setError('Please enter a task prompt.');
      return;
    }
    setRunning(true);
    setError(null);
    setResult(null);
    try {
      const res = await requestStrategyAiAssist({
        prompt: trimmed,
        max_steps: Number(maxSteps) || 6,
        timeout_s: Number(timeoutS) || 90,
        currentStrategy: currentStrategy || null,
      });
      setResult(res);
    } catch (err) {
      setError(
        err?.response?.data?.error ||
          err?.message ||
          'Failed to run AI Strategy Agent.'
      );
    } finally {
      setRunning(false);
    }
  };

  const [aiConfig, setAiConfig] = useState(null);

  useEffect(() => {
    let cancelled = false;
    fetchStrategyAiConfig()
      .then((res) => {
        if (!cancelled && res?.success) {
          setAiConfig(res);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="card shadow-sm border-info mb-4">
      <div className="card-header bg-dark text-info d-flex justify-content-between align-items-center py-2">
        <div className="d-flex align-items-center gap-2 flex-wrap">
          <span className="fw-bold small">🤖 AI Strategy Agent Runner</span>
          {aiConfig && (
            <>
              <span className="badge bg-secondary text-light">
                LLM_PROVIDER: {aiConfig.llm_provider}
              </span>
              <span className="badge bg-info text-dark">
                {aiConfig.llm_provider === 'llama'
                  ? `LLAMA_MODEL: ${aiConfig.llama_model}`
                  : `GEMINI_MODEL: ${aiConfig.gemini_model}`}
              </span>
            </>
          )}
        </div>
        {onClose && (
          <button
            type="button"
            className="btn-close btn-close-white btn-sm"
            aria-label="Close AI Agent Runner"
            onClick={onClose}
          />
        )}
      </div>
      <div className="card-body p-3">
        <div className="row g-3">
          {/* Left Column: Agent Task Runner */}
          <div className="col-lg-5 border-end">
            <div className="text-info fw-bold small text-uppercase mb-2">
              Agent Task Runner
            </div>
            <div className="mb-2">
              <label className="form-label small text-secondary mb-1">
                Task Prompt (1–4,000 chars)
              </label>
              <textarea
                className="form-control form-control-sm"
                rows={4}
                maxLength={4000}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Describe the strategy you want to create or inspect..."
              />
            </div>

            <div className="row g-2 mb-3">
              <div className="col-6">
                <label className="form-label small text-secondary mb-1">
                  max_steps (1–10)
                </label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  className="form-control form-control-sm"
                  value={maxSteps}
                  onChange={(e) => setMaxSteps(e.target.value)}
                />
              </div>
              <div className="col-6">
                <label className="form-label small text-secondary mb-1">
                  timeout_s (10–120)
                </label>
                <input
                  type="number"
                  min={10}
                  max={120}
                  className="form-control form-control-sm"
                  value={timeoutS}
                  onChange={(e) => setTimeoutS(e.target.value)}
                />
              </div>
            </div>

            <button
              type="button"
              className="btn btn-info btn-sm w-100 fw-semibold mb-3"
              disabled={running}
              onClick={handleRun}
            >
              {running ? 'Running Agent...' : 'Run Agent'}
            </button>

            <div className="text-info fw-bold small text-uppercase mb-2">
              Sample Prompts by Tool
            </div>
            <select
              aria-label="Select a sample prompt by tool"
              className="form-select form-select-sm mb-2"
              value={prompt}
              onChange={(e) => {
                if (e.target.value) setPrompt(e.target.value);
              }}
            >
              <option value="">-- Choose a tool-specific sample prompt --</option>
              {TOOL_SAMPLE_GROUPS.map((group) => (
                <optgroup key={group.tool} label={`Tool: ${group.tool}`}>
                  {group.prompts.map((sample, idx) => (
                    <option key={`${group.tool}-${idx}`} value={sample}>
                      {sample}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>

            <div className="text-info fw-bold small text-uppercase mt-3 mb-1">
              Actual Message Sent to AI
            </div>
            <textarea
              aria-label="Actual message sent to AI"
              className="form-control form-control-sm mb-2 font-monospace"
              rows={3}
              readOnly
              value={actualMessageSent}
            />
            <div className="p-2 rounded bg-body-tertiary border small">
              <Markdown>{actualMessageSent}</Markdown>
            </div>
          </div>

          {/* Right Column: Execution Result & Trace */}
          <div className="col-lg-7">
            <div className="text-info fw-bold small text-uppercase mb-2">
              Execution Result &amp; Trace
            </div>

            {running && (
              <div className="text-secondary small">Running agent...</div>
            )}

            {error && (
              <div className="alert alert-danger py-2 px-3 small mb-2">
                {error}
              </div>
            )}

            {!running && !error && !result && (
              <div className="text-secondary small">
                Enter a prompt or pick a sample task, then click{' '}
                <strong>Run Agent</strong>.
              </div>
            )}

            {result && (
              <div className="d-flex flex-column gap-3">
                <div className="p-2 rounded bg-body-tertiary border small">
                  <div className="fw-semibold mb-1">Answer</div>
                  <Markdown>{result.answer}</Markdown>
                </div>

                {result.draftStrategy && (
                  <div className="p-2 rounded border border-success bg-success-subtle small d-flex justify-content-between align-items-center gap-2">
                    <div>
                      <strong>Draft Ready:</strong> {result.draftStrategy.name}{' '}
                      (<code>{result.draftStrategy.strategy_code}</code> •{' '}
                      {result.draftStrategy.timeframe})
                    </div>
                    <button
                      type="button"
                      className="btn btn-success btn-sm fw-semibold"
                      onClick={() => onApplyDraft?.(result.draftStrategy)}
                    >
                      Apply Draft to Editor
                    </button>
                  </div>
                )}

                {result.draftAlert && (
                  <div className="p-2 rounded border border-warning bg-warning-subtle small d-flex justify-content-between align-items-center gap-2">
                    <div>
                      <strong>Alert Draft Ready:</strong>{' '}
                      <code>{result.draftAlert.symbol}</code>{' '}
                      {result.draftAlert.condition}{' '}
                      <strong>{result.draftAlert.target_price}</strong>
                      {result.draftAlert.note ? ` — ${result.draftAlert.note}` : ''}
                    </div>
                  </div>
                )}

                {result.timings && (
                  <div className="d-flex flex-wrap gap-2 small text-secondary">
                    {result.model && (
                      <span>
                        Model: <code>{result.model}</code>
                        {result.provider ? ` (${result.provider})` : ''} •
                      </span>
                    )}
                    <span>Total: {result.timings.total_ms}ms</span>
                    <span>• LLM: {result.timings.llm_ms}ms</span>
                    <span>• Tools: {result.timings.tool_ms}ms</span>
                    {result.trace && (
                      <span>
                        • Steps: {result.trace.steps?.length || 0} (Validation
                        errors: {result.trace.validation_errors || 0})
                      </span>
                    )}
                  </div>
                )}

                {result.trace?.steps?.length > 0 && (
                  <div>
                    <div className="fw-semibold small mb-1">Tool Trace</div>
                    <div className="d-flex flex-column gap-1">
                      {result.trace.steps.map((s) => (
                        <div
                          key={s.step}
                          className="p-2 rounded border bg-body-tertiary"
                          style={{ fontSize: '0.75rem' }}
                        >
                          <div className="fw-semibold">
                            Step {s.step} (LLM {s.llm_ms}ms)
                          </div>
                          {s.tools?.map((t, i) => (
                            <div key={i} className="text-secondary mt-1">
                              <code>{t.name}</code> —{' '}
                              {t.ok ? 'OK' : 'Error'} ({t.tool_ms}ms)
                            </div>
                          ))}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
