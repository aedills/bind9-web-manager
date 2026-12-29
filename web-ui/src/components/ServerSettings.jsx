import React, { useState, useEffect, useCallback } from 'react';
import { apiRequest } from '../utils/api';

const FORWARDER_PRESETS = [
  { label: 'Cloudflare', ip: '1.1.1.1' },
  { label: 'Cloudflare Secondary', ip: '1.0.0.1' },
  { label: 'Google', ip: '8.8.8.8' },
  { label: 'Google Secondary', ip: '8.8.4.4' },
  { label: 'Quad9', ip: '9.9.9.9' }
];

const TagListInput = ({ items, onChange, placeholder, emptyText, presets = [] }) => {
  const [draft, setDraft] = useState('');

  const addValue = (val) => {
    const cleaned = val.trim().replace(/;+$/, '');
    if (!cleaned || items.includes(cleaned)) return;
    onChange([...items, cleaned]);
  };

  const handleAdd = () => {
    if (!draft.trim()) return;
    addValue(draft);
    setDraft('');
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleAdd();
    }
  };

  const handleRemove = (target) => {
    onChange(items.filter((item) => item !== target));
  };

  return (
    <div className="space-y-2.5">
      <div className="flex gap-2">
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className="flex-1 min-w-0 rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
        />
        <button
          type="button"
          onClick={handleAdd}
          className="px-3.5 py-2 rounded-lg text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 transition-colors shrink-0"
        >
          + Add
        </button>
      </div>

      {presets.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {presets.map((preset) => {
            const exists = items.includes(preset.ip);
            return (
              <button
                key={preset.ip}
                type="button"
                disabled={exists}
                onClick={() => addValue(preset.ip)}
                className="px-2.5 py-1 rounded-md text-xs font-medium bg-slate-100 text-slate-700 hover:bg-slate-200 disabled:opacity-40 transition-colors"
              >
                + {preset.label} ({preset.ip})
              </button>
            );
          })}
        </div>
      )}

      {items.length === 0 ? (
        <p className="text-xs text-slate-400 italic">{emptyText || 'None configured'}</p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {items.map((item) => (
            <span
              key={item}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-mono font-medium bg-slate-100 text-slate-800 border border-slate-200"
            >
              {item}
              <button
                type="button"
                onClick={() => handleRemove(item)}
                className="text-slate-400 hover:text-red-600 font-sans leading-none"
              >
                ✕
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
};

const ToggleSwitch = ({ checked, onChange, label, description }) => (
  <div className="flex items-center justify-between gap-4 py-2">
    <div>
      <p className="text-sm font-medium text-slate-900">{label}</p>
      {description && <p className="text-xs text-slate-500 mt-0.5">{description}</p>}
    </div>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
        checked ? 'bg-indigo-600' : 'bg-slate-300'
      }`}
    >
      <span
        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
          checked ? 'translate-x-5' : 'translate-x-0'
        }`}
      />
    </button>
  </div>
);

const ServerSettings = ({ token, onLogout, onNotify }) => {
  const [form, setForm] = useState(null);
  const [original, setOriginal] = useState(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [autoReconfig, setAutoReconfig] = useState(true);
  const [errorBanner, setErrorBanner] = useState(null);

  const fetchSettings = useCallback(async () => {
    setLoading(true);
    setErrorBanner(null);
    try {
      const data = await apiRequest('/api/settings', {
        token,
        onUnauthorized: onLogout
      });
      setForm(data);
      setOriginal(data);
    } catch (err) {
      onNotify('error', err.message);
    } finally {
      setLoading(false);
    }
  }, [token, onLogout, onNotify]);

  useEffect(() => {
    fetchSettings();
  }, [fetchSettings]);

  const isDirty = form && original && JSON.stringify(form) !== JSON.stringify(original);

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    setErrorBanner(null);
    try {
      const res = await apiRequest('/api/settings', {
        method: 'PUT',
        token,
        onUnauthorized: onLogout,
        body: {
          ...form,
          validate: true,
          reconfig: autoReconfig
        }
      });
      if (res.settings) {
        setForm(res.settings);
        setOriginal(res.settings);
      } else {
        setOriginal(form);
      }
      if (res.reconfig && !res.reconfig.success) {
        onNotify('warning', `Settings saved, but rndc reconfig failed: ${res.reconfig.error}`);
      } else {
        onNotify('success', `Server settings saved${autoReconfig ? ' and applied' : ''}.`);
      }
    } catch (err) {
      const rolledBack = err.data && err.data.rolled_back;
      setErrorBanner(
        rolledBack
          ? `Validation failed (changes rolled back): ${err.message}`
          : err.message
      );
      onNotify('error', rolledBack ? 'Validation failed — changes were rolled back.' : err.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading && !form) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-12 text-center shadow-sm">
        <div className="inline-block animate-spin rounded-full h-7 w-7 border-2 border-slate-200 border-t-indigo-600"></div>
        <p className="mt-2 text-slate-500 text-sm">Loading BIND9 settings...</p>
      </div>
    );
  }

  if (!form) return null;

  return (
    <form onSubmit={handleSave} className="space-y-6">
      {errorBanner && (
        <div className="px-4 py-3 rounded-xl bg-red-50 border border-red-200 text-xs font-mono text-red-700 whitespace-pre-wrap">
          {errorBanner}
        </div>
      )}

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 bg-slate-50">
          <h3 className="text-sm font-semibold text-slate-900">DNS Forwarders</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Upstream DNS servers used when resolving external queries
          </p>
        </div>
        <div className="p-5 space-y-5">
          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-2">
              Forwarder IP Addresses
            </label>
            <TagListInput
              items={form.forwarders}
              onChange={(list) => setForm((prev) => ({ ...prev, forwarders: list }))}
              placeholder="e.g. 1.1.1.1 or 8.8.8.8"
              emptyText="No forwarders configured (BIND9 will resolve recursively via root servers)."
              presets={FORWARDER_PRESETS}
            />
          </div>

          <div className="max-w-xs">
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
              Forward Mode
            </label>
            <select
              value={form.forward_mode}
              onChange={(e) => setForm((prev) => ({ ...prev, forward_mode: e.target.value }))}
              disabled={form.forwarders.length === 0}
              className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none disabled:bg-slate-100 disabled:text-slate-400"
            >
              <option value="first">first (try forwarders, fallback to root)</option>
              <option value="only">only (use forwarders exclusively)</option>
            </select>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 bg-slate-50">
          <h3 className="text-sm font-semibold text-slate-900">Resolver, Security & Cache</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Global BIND9 options stored in <code className="font-mono">named.conf.options</code>
          </p>
        </div>
        <div className="p-5 space-y-5">
          <div className="divide-y divide-slate-100">
            <ToggleSwitch
              checked={form.recursion}
              onChange={(val) => setForm((prev) => ({ ...prev, recursion: val }))}
              label="Enable Recursion"
              description="Allow BIND9 to resolve non-authoritative domains (overridden per view on master)"
            />
            <ToggleSwitch
              checked={form.minimal_responses}
              onChange={(val) => setForm((prev) => ({ ...prev, minimal_responses: val }))}
              label="Minimal Responses"
              description="Omit unnecessary authority/additional sections to reduce response size"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-2 border-t border-slate-100">
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                DNSSEC Validation
              </label>
              <select
                value={form.dnssec_validation}
                onChange={(e) => setForm((prev) => ({ ...prev, dnssec_validation: e.target.value }))}
                className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
              >
                <option value="auto">auto (recommended)</option>
                <option value="yes">yes</option>
                <option value="no">no</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                Max Cache Size
              </label>
              <input
                type="text"
                value={form.max_cache_size}
                onChange={(e) => setForm((prev) => ({ ...prev, max_cache_size: e.target.value }))}
                placeholder="default, 128m, 256m, 512m"
                className="block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 pt-2 border-t border-slate-100">
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-2">
                Allow Query
              </label>
              <TagListInput
                items={form.allow_query}
                onChange={(list) => setForm((prev) => ({ ...prev, allow_query: list }))}
                placeholder="any or 10.0.0.0/8"
                emptyText="At least one entry required (e.g. any)"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-2">
                Listen On (IPv4)
              </label>
              <TagListInput
                items={form.listen_on}
                onChange={(list) => setForm((prev) => ({ ...prev, listen_on: list }))}
                placeholder="any or 10.0.14.85"
                emptyText="Defaults to any"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-2">
                Listen On (IPv6)
              </label>
              <TagListInput
                items={form.listen_on_v6}
                onChange={(list) => setForm((prev) => ({ ...prev, listen_on_v6: list }))}
                placeholder="any or none"
                emptyText="Defaults to any"
              />
            </div>
          </div>
        </div>
      </div>

      {form.is_master && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 bg-slate-50">
            <h3 className="text-sm font-semibold text-slate-900">Internal Network ACL</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Client CIDRs matched by <code className="font-mono">acl "internal-nets"</code> in <code className="font-mono">named.conf.view</code>
            </p>
          </div>
          <div className="p-5">
            <TagListInput
              items={form.internal_nets}
              onChange={(list) => setForm((prev) => ({ ...prev, internal_nets: list }))}
              placeholder="e.g. 10.0.10.0/24 or 192.168.25.0/24"
              emptyText="At least one internal subnet is required"
            />
          </div>
        </div>
      )}

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm px-5 py-4 flex flex-wrap items-center justify-between gap-4">
        <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={autoReconfig}
            onChange={(e) => setAutoReconfig(e.target.checked)}
            className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
          />
          <span>Run <code className="font-mono text-slate-800">rndc reconfig</code> after saving (with automatic rollback on syntax error)</span>
        </label>

        <div className="flex items-center gap-2.5">
          {isDirty && (
            <button
              type="button"
              onClick={() => {
                setForm(original);
                setErrorBanner(null);
              }}
              className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors"
            >
              Reset
            </button>
          )}
          <button
            type="submit"
            disabled={saving || !isDirty}
            className="px-5 py-2 rounded-lg text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 shadow-sm transition-colors"
          >
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </div>
    </form>
  );
};

export default ServerSettings;
