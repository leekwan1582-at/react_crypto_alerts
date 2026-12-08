/**
 * @file Admin Indicators Management Page
 * @description Admin-only CRUD UI for managing `whitelisted_indicators`
 * (`GET/POST/PUT/DELETE /api/indicators`).
 * @module pages/AdminIndicatorsPage
 */

import { useState, useEffect, useCallback } from 'react';
import { useAtomValue } from 'jotai';
import Swal from 'sweetalert2';
import Navbar from '../components/common/Navbar.jsx';
import { currentUserAtom } from '../atoms/cryptoAlertsAtoms.js';
import {
  fetchIndicators,
  createIndicator,
  updateIndicator,
  deleteIndicator,
} from '../api/cryptoAlertsApi.js';

const EMPTY_FORM = {
  dsl_token: '',
  name: '',
  description: '',
  default_params_json: '{"period": 14}',
  formula_code: 'return talib("rsi", candles, params.period || 14);',
  is_active: true,
};

export default function AdminIndicatorsPage() {
  const currentUser = useAtomValue(currentUserAtom);
  const isAdmin = String(currentUser?.role || '').toUpperCase() === 'ADMIN';

  const [indicators, setIndicators] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const loadIndicators = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetchIndicators(true);
      setIndicators(res?.indicators || []);
    } catch (err) {
      setError(err?.response?.data?.error || err.message || 'Failed to load indicators.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isAdmin) {
      loadIndicators();
    } else {
      setLoading(false);
    }
  }, [isAdmin, loadIndicators]);

  function openCreate() {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setError('');
    setShowForm(true);
  }

  function openEdit(item) {
    setEditingId(item.id);
    setForm({
      dsl_token: item.dsl_token || '',
      name: item.name || '',
      description: item.description || '',
      default_params_json:
        typeof item.default_params_json === 'string'
          ? item.default_params_json
          : JSON.stringify(item.default_params ?? item.default_params_json ?? {}),
      formula_code: item.formula_code || '',
      is_active: Boolean(item.is_active),
    });
    setError('');
    setShowForm(true);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      if (editingId) {
        await updateIndicator(editingId, form);
      } else {
        await createIndicator(form);
      }
      setShowForm(false);
      await loadIndicators();
      Swal.fire({
        icon: 'success',
        title: editingId ? 'Indicator updated' : 'Indicator created',
        timer: 1500,
        showConfirmButton: false,
      });
    } catch (err) {
      setError(err?.response?.data?.error || err.message || 'Failed to save indicator.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(item) {
    const result = await Swal.fire({
      icon: 'warning',
      title: `Delete "${item.dsl_token}"?`,
      text: 'This removes the indicator from whitelisted_indicators.',
      showCancelButton: true,
      confirmButtonText: 'Delete',
      confirmButtonColor: '#dc3545',
    });
    if (!result.isConfirmed) return;

    try {
      await deleteIndicator(item.id);
      await loadIndicators();
    } catch (err) {
      Swal.fire({
        icon: 'error',
        title: 'Delete failed',
        text: err?.response?.data?.error || err.message,
      });
    }
  }

  return (
    <div className="min-vh-100">
      <Navbar />
      <div className="container py-4">
        <div className="d-flex justify-content-between align-items-center mb-3">
          <div>
            <h2 className="h4 mb-1">Whitelisted Indicators</h2>
            <p className="text-muted small mb-0">
              Manage global custom &amp; TA-Lib indicators available to CUSTOM_RULE_DSL and the AI Strategy Agent.
            </p>
          </div>
          {isAdmin && (
            <button type="button" className="btn btn-primary btn-sm" onClick={openCreate}>
              + Add Indicator
            </button>
          )}
        </div>

        {!isAdmin ? (
          <div className="alert alert-danger">Admin access required to manage whitelisted indicators.</div>
        ) : (
          <>
            {error && <div className="alert alert-danger">{error}</div>}

            {showForm && (
              <div className="card shadow-sm mb-4">
                <div className="card-header d-flex justify-content-between align-items-center">
                  <span className="fw-semibold">{editingId ? 'Edit Indicator' : 'New Indicator'}</span>
                  <button
                    type="button"
                    className="btn-close"
                    aria-label="Close"
                    onClick={() => setShowForm(false)}
                  />
                </div>
                <form onSubmit={handleSubmit} className="card-body">
                  <div className="row g-3">
                    <div className="col-md-4">
                      <label className="form-label small fw-semibold">DSL Token</label>
                      <input
                        type="text"
                        className="form-control form-control-sm"
                        value={form.dsl_token}
                        onChange={(e) => setForm({ ...form, dsl_token: e.target.value })}
                        placeholder="e.g. mom"
                        required
                      />
                    </div>
                    <div className="col-md-4">
                      <label className="form-label small fw-semibold">Name</label>
                      <input
                        type="text"
                        className="form-control form-control-sm"
                        value={form.name}
                        onChange={(e) => setForm({ ...form, name: e.target.value })}
                        placeholder="e.g. Momentum"
                        required
                      />
                    </div>
                    <div className="col-md-4 d-flex align-items-end">
                      <div className="form-check mb-1">
                        <input
                          id="indicator-active"
                          type="checkbox"
                          className="form-check-input"
                          checked={form.is_active}
                          onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                        />
                        <label htmlFor="indicator-active" className="form-check-label small fw-semibold">
                          Active
                        </label>
                      </div>
                    </div>
                    <div className="col-12">
                      <label className="form-label small fw-semibold">Description</label>
                      <input
                        type="text"
                        className="form-control form-control-sm"
                        value={form.description}
                        onChange={(e) => setForm({ ...form, description: e.target.value })}
                        placeholder="Optional description"
                      />
                    </div>
                    <div className="col-12">
                      <label className="form-label small fw-semibold">Default Params (JSON)</label>
                      <input
                        type="text"
                        className="form-control form-control-sm font-monospace"
                        value={form.default_params_json}
                        onChange={(e) => setForm({ ...form, default_params_json: e.target.value })}
                        required
                      />
                    </div>
                    <div className="col-12">
                      <label className="form-label small fw-semibold">Formula Code (JS Sandbox)</label>
                      <textarea
                        rows={4}
                        className="form-control form-control-sm font-monospace"
                        value={form.formula_code}
                        onChange={(e) => setForm({ ...form, formula_code: e.target.value })}
                        required
                      />
                    </div>
                  </div>
                  <div className="mt-3 d-flex gap-2 justify-content-end">
                    <button
                      type="button"
                      className="btn btn-outline-secondary btn-sm"
                      onClick={() => setShowForm(false)}
                    >
                      Cancel
                    </button>
                    <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>
                      {saving ? 'Validating & Saving...' : 'Save Indicator'}
                    </button>
                  </div>
                </form>
              </div>
            )}

            <div className="card shadow-sm">
              <div className="table-responsive">
                <table className="table table-hover table-sm align-middle mb-0">
                  <thead>
                    <tr>
                      <th>DSL Token</th>
                      <th>Name</th>
                      <th>Default Params</th>
                      <th>Status</th>
                      <th className="text-end">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading ? (
                      <tr>
                        <td colSpan={5} className="text-center py-4 text-muted">
                          Loading indicators...
                        </td>
                      </tr>
                    ) : indicators.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="text-center py-4 text-muted">
                          No whitelisted indicators found.
                        </td>
                      </tr>
                    ) : (
                      indicators.map((item) => (
                        <tr key={item.id}>
                          <td className="font-monospace fw-semibold">{item.dsl_token}</td>
                          <td>
                            <div>{item.name}</div>
                            {item.description && (
                              <div className="text-muted small">{item.description}</div>
                            )}
                          </td>
                          <td className="font-monospace small">
                            {typeof item.default_params_json === 'string'
                              ? item.default_params_json
                              : JSON.stringify(item.default_params ?? item.default_params_json ?? {})}
                          </td>
                          <td>
                            <span
                              className={`badge ${item.is_active ? 'bg-success' : 'bg-secondary'}`}
                            >
                              {item.is_active ? 'Active' : 'Inactive'}
                            </span>
                          </td>
                          <td className="text-end">
                            <button
                              type="button"
                              className="btn btn-outline-primary btn-sm me-1"
                              onClick={() => openEdit(item)}
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              className="btn btn-outline-danger btn-sm"
                              onClick={() => handleDelete(item)}
                            >
                              Delete
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
