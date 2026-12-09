import React, { useEffect, useRef, useState } from 'react';
import Markdown from 'react-markdown';
import {
  deleteAiConversation,
  fetchAiConversationMessages,
  fetchAiConversations,
  requestStrategyAiAssist,
} from '../../api/cryptoAlertsApi';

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

export default function StrategyAiRunnerPanel({
  currentStrategy,
  onApplyDraft,
  onClose,
}) {
  const [conversations, setConversations] = useState([]);
  const [activeConvId, setActiveConvId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [prompt, setPrompt] = useState('');
  const [maxSteps, setMaxSteps] = useState(6);
  const [timeoutS, setTimeoutS] = useState(90);
  const [showSettings, setShowSettings] = useState(false);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState(null);
  const [copiedId, setCopiedId] = useState(null);
  const [expandedTrace, setExpandedTrace] = useState({});
  const feedEndRef = useRef(null);

  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, running]);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const res = await fetchAiConversations();
        const list = res?.conversations || [];
        if (!mounted) return;
        setConversations(list);
        if (list.length > 0) {
          setActiveConvId(list[0].id);
          const msgRes = await fetchAiConversationMessages(list[0].id);
          if (mounted) setMessages(msgRes?.messages || []);
        }
      } catch {
        // Non-fatal on initial load
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const handleSelectConversation = async (convId) => {
    if (!convId) {
      setActiveConvId(null);
      setMessages([]);
      return;
    }
    setActiveConvId(Number(convId));
    setError(null);
    try {
      const res = await fetchAiConversationMessages(convId);
      setMessages(res?.messages || []);
    } catch (err) {
      setError(err?.response?.data?.error || 'Failed to load conversation.');
    }
  };

  const handleNewChat = () => {
    setActiveConvId(null);
    setMessages([]);
    setError(null);
  };

  const handleDeleteChat = async () => {
    if (!activeConvId) return;
    try {
      await deleteAiConversation(activeConvId);
      const remaining = conversations.filter((c) => c.id !== activeConvId);
      setConversations(remaining);
      if (remaining.length > 0) {
        await handleSelectConversation(remaining[0].id);
      } else {
        handleNewChat();
      }
    } catch (err) {
      setError(err?.response?.data?.error || 'Failed to delete conversation.');
    }
  };

  const handleCopy = async (id, text) => {
    try {
      await navigator.clipboard.writeText(text || '');
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleSend = async () => {
    const trimmed = prompt.trim();
    if (!trimmed || running) return;

    const optimisticUserMsg = {
      id: `tmp-u-${Date.now()}`,
      role: 'user',
      content: trimmed,
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticUserMsg]);
    setPrompt('');
    setRunning(true);
    setError(null);

    try {
      const res = await requestStrategyAiAssist({
        conversation_id: activeConvId,
        prompt: trimmed,
        max_steps: Number(maxSteps) || 6,
        timeout_s: Number(timeoutS) || 90,
        currentStrategy: currentStrategy || null,
      });

      if (res.conversation_id && res.conversation_id !== activeConvId) {
        setActiveConvId(res.conversation_id);
        setConversations((prev) => [
          { id: res.conversation_id, title: res.conversation_title || trimmed.slice(0, 80) },
          ...prev.filter((c) => c.id !== res.conversation_id),
        ]);
      }

      const assistantMsg = {
        id: `tmp-a-${Date.now()}`,
        role: 'assistant',
        content: res.answer,
        model: res.model,
        provider: res.provider,
        timings: res.timings,
        trace: res.trace,
        draftStrategy: res.draftStrategy,
        draftAlert: res.draftAlert,
        created_at: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      console.error('[StrategyAiRunnerPanel] ai-assist error:', err?.response?.data || err);
      setError(
        err?.response?.data?.error ||
          err?.message ||
          'Failed to run AI Strategy Agent.'
      );
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="card shadow-sm border-info mb-4">
      <div className="card-header bg-dark text-info d-flex flex-wrap justify-content-between align-items-center gap-2 py-2">
        <div className="d-flex align-items-center gap-2">
          <span className="fw-bold small">🤖 Strategy AI Chatbot</span>
          <select
            aria-label="Select conversation"
            className="form-select form-select-sm bg-dark text-light border-secondary"
            style={{ maxWidth: '220px' }}
            value={activeConvId || ''}
            onChange={(e) => handleSelectConversation(e.target.value)}
          >
            <option value="">-- New Conversation --</option>
            {conversations.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="btn btn-sm btn-outline-info py-0 px-2"
            onClick={handleNewChat}
          >
            ➕ New Chat
          </button>
          {activeConvId && (
            <button
              type="button"
              className="btn btn-sm btn-outline-danger py-0 px-2"
              onClick={handleDeleteChat}
              title="Delete Conversation"
            >
              🗑️
            </button>
          )}
        </div>

        <div className="d-flex align-items-center gap-2">
          <button
            type="button"
            className="btn btn-sm btn-outline-secondary py-0 px-2 text-light"
            onClick={() => setShowSettings((p) => !p)}
          >
            ⚙️
          </button>
          {onClose && (
            <button
              type="button"
              className="btn-close btn-close-white btn-sm"
              aria-label="Close AI Chatbot"
              onClick={onClose}
            />
          )}
        </div>
      </div>

      {showSettings && (
        <div className="px-3 py-2 bg-body-tertiary border-bottom d-flex flex-wrap gap-3 align-items-center small">
          <div className="d-flex align-items-center gap-1">
            <label className="text-secondary mb-0">max_steps (1–10):</label>
            <input
              type="number"
              min={1}
              max={10}
              className="form-control form-control-sm"
              style={{ width: '70px' }}
              value={maxSteps}
              onChange={(e) => setMaxSteps(e.target.value)}
            />
          </div>
          <div className="d-flex align-items-center gap-1">
            <label className="text-secondary mb-0">timeout_s (10–120):</label>
            <input
              type="number"
              min={10}
              max={120}
              className="form-control form-control-sm"
              style={{ width: '80px' }}
              value={timeoutS}
              onChange={(e) => setTimeoutS(e.target.value)}
            />
          </div>
          {currentStrategy && (
            <span className="badge bg-primary-subtle text-primary">
              Context: {currentStrategy.name}
            </span>
          )}
        </div>
      )}

      <div
        className="card-body p-3 d-flex flex-column gap-2"
        style={{ maxHeight: '460px', overflowY: 'auto' }}
      >
        {messages.length === 0 && !running && (
          <div className="text-center text-secondary small my-4">
            Start a conversation below or pick a sample prompt to draft, backtest, or audit strategies.
          </div>
        )}

        {messages.map((msg) => {
          const isUser = msg.role === 'user';
          const traceOpen = Boolean(expandedTrace[msg.id]);
          return (
            <div
              key={msg.id}
              className={`d-flex flex-column ${
                isUser ? 'align-items-end' : 'align-items-start'
              }`}
            >
              <div
                className={`p-2 px-3 rounded border small ${
                  isUser
                    ? 'bg-primary text-white border-primary'
                    : 'bg-body-tertiary border-secondary-subtle'
                }`}
                style={{ maxWidth: '85%' }}
              >
                {isUser ? (
                  <div style={{ whiteSpace: 'pre-wrap' }}>{msg.content}</div>
                ) : (
                  <>
                    <div className="d-flex justify-content-between align-items-center gap-2 mb-1">
                      <span className="fw-semibold text-info" style={{ fontSize: '0.72rem' }}>
                        AI Assistant {msg.model ? `• ${msg.model}` : ''}
                      </span>
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-secondary py-0 px-2"
                        style={{ fontSize: '0.7rem' }}
                        onClick={() => handleCopy(msg.id, msg.content)}
                      >
                        {copiedId === msg.id ? 'Copied!' : 'Copy'}
                      </button>
                    </div>
                    <Markdown>{msg.content}</Markdown>

                    {msg.draftStrategy && (
                      <div className="mt-2 p-2 rounded border border-success bg-success-subtle d-flex justify-content-between align-items-center gap-2">
                        <div>
                          <strong>Draft Ready:</strong> {msg.draftStrategy.name}{' '}
                          (<code>{msg.draftStrategy.strategy_code}</code> •{' '}
                          {msg.draftStrategy.timeframe})
                        </div>
                        <button
                          type="button"
                          className="btn btn-success btn-sm fw-semibold"
                          onClick={() => onApplyDraft?.(msg.draftStrategy)}
                        >
                          Apply Draft to Editor
                        </button>
                      </div>
                    )}

                    {msg.draftAlert && (
                      <div className="mt-2 p-2 rounded border border-warning bg-warning-subtle">
                        <strong>Alert Draft Ready:</strong>{' '}
                        <code>{msg.draftAlert.symbol}</code>{' '}
                        {msg.draftAlert.condition}{' '}
                        <strong>{msg.draftAlert.target_price}</strong>
                        {msg.draftAlert.note ? ` — ${msg.draftAlert.note}` : ''}
                      </div>
                    )}

                    {(msg.timings || msg.trace?.steps?.length > 0) && (
                      <div className="mt-2">
                        <button
                          type="button"
                          className="btn btn-link btn-sm p-0 text-secondary text-decoration-none"
                          style={{ fontSize: '0.72rem' }}
                          onClick={() =>
                            setExpandedTrace((prev) => ({
                              ...prev,
                              [msg.id]: !prev[msg.id],
                            }))
                          }
                        >
                          {traceOpen ? '▼ Hide Trace' : '▶ Show Trace'}{' '}
                          {msg.timings
                            ? `(${msg.timings.total_ms}ms • LLM ${msg.timings.llm_ms}ms • Tools ${msg.timings.tool_ms}ms)`
                            : ''}
                        </button>
                        {traceOpen && msg.trace?.steps?.length > 0 && (
                          <div className="mt-1 d-flex flex-column gap-1">
                            {msg.trace.steps.map((s) => (
                              <div
                                key={s.step}
                                className="p-1 px-2 rounded border bg-body"
                                style={{ fontSize: '0.72rem' }}
                              >
                                <strong>Step {s.step}</strong> (LLM {s.llm_ms}ms)
                                {s.tools?.map((t, i) => (
                                  <div key={i} className="text-secondary">
                                    <code>{t.name}</code> — {t.ok ? 'OK' : 'Error'} ({t.tool_ms}ms)
                                  </div>
                                ))}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          );
        })}

        {running && (
          <div className="text-secondary small">🤖 Thinking &amp; running tools...</div>
        )}

        {error && (
          <div className="alert alert-danger py-2 px-3 small mb-0">{error}</div>
        )}
        <div ref={feedEndRef} />
      </div>

      <div className="card-footer bg-body-tertiary p-2">
        <select
          aria-label="Select a sample prompt by tool"
          className="form-select form-select-sm mb-2"
          value=""
          onChange={(e) => {
            if (e.target.value) setPrompt(e.target.value);
          }}
        >
          <option value="">-- Insert a tool-specific sample prompt --</option>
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

        <div className="d-flex gap-2">
          <textarea
            className="form-control form-control-sm"
            rows={2}
            maxLength={4000}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSend();
              }
            }}
            placeholder="Ask the AI Strategy Assistant... (Enter to send, Shift+Enter for newline)"
          />
          <button
            type="button"
            className="btn btn-info btn-sm fw-semibold px-3"
            disabled={running || !prompt.trim()}
            onClick={handleSend}
          >
            {running ? '...' : 'Send'}
          </button>
        </div>
      </div>
    </div>
  );
}
