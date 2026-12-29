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
  const [section, setSection] = useState('global');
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

  const updateSection = (sec, patch) => {
    setForm((prev) => ({
      ...prev,
      [sec]: {
        ...prev[sec],
        ...patch
      }
    }));
  };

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
          global: form.global,
          internal: form.internal,
          external: form.external,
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

  const tabs = form.is_master
    ? [
        { id: 'global', label: 'Global Config' },
        { id: 'internal', label: 'Internal View' },
        { id: 'external', label: 'External View' }
      ]
    : [{ id: 'global', label: 'Global Config' }];

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="bg-white rounded-xl border border-slate-200 p-1 inline-flex shadow-sm">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSection(tab.id)}
              className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
                section === tab.id
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {isDirty && (
          <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-100 text-amber-800">
            Unsaved changes
          </span>
        )}
      </div>

      {errorBanner && (
        <div className="px-4 py-3 rounded-xl bg-red-50 border border-red-200 text-xs font-mono text-red-700 whitespace-pre-wrap">
          {errorBanner}
        </div>
      )}

      {section === 'global' && (
        <>
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 bg-slate-50">
              <h3 className="text-sm font-semibold text-slate-900">Default DNS Forwarders</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Server-wide upstream DNS servers in <code className="font-mono">named.conf.options</code> (used unless overridden per view)
              </p>
            </div>
            <div className="p-5 space-y-5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-2">
                  Forwarder IP Addresses
                </label>
                <TagListInput
                  items={form.global.forwarders}
                  onChange={(list) => updateSection('global', { forwarders: list })}
                  placeholder="e.g. 1.1.1.1 or 8.8.8.8"
                  emptyText="No default forwarders configured (BIND9 resolves recursively via root servers)."
                  presets={FORWARDER_PRESETS}
                />
              </div>

              <div className="max-w-xs">
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                  Forward Mode
                </label>
                <select
                  value={form.global.forward_mode}
                  onChange={(e) => updateSection('global', { forward_mode: e.target.value })}
                  disabled={form.global.forwarders.length === 0}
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
                  checked={form.global.recursion}
                  onChange={(val) => updateSection('global', { recursion: val })}
                  label="Default Recursion"
                  description="Default recursion policy when not overridden by a view"
                />
                <ToggleSwitch
                  checked={form.global.minimal_responses}
                  onChange={(val) => updateSection('global', { minimal_responses: val })}
                  label="Minimal Responses"
                  description="Omit unnecessary authority/additional sections to reduce packet size"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-2 border-t border-slate-100">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                    DNSSEC Validation
                  </label>
                  <select
                    value={form.global.dnssec_validation}
                    onChange={(e) => updateSection('global', { dnssec_validation: e.target.value })}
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
                    value={form.global.max_cache_size}
                    onChange={(e) => updateSection('global', { max_cache_size: e.target.value })}
                    placeholder="default, 128m, 256m, 512m"
                    className="block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 pt-2 border-t border-slate-100">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-2">
                    Default Allow Query
                  </label>
                  <TagListInput
                    items={form.global.allow_query}
                    onChange={(list) => updateSection('global', { allow_query: list })}
                    placeholder="any or 10.0.0.0/8"
                    emptyText="At least one entry required (e.g. any)"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-2">
                    Listen On (IPv4)
                  </label>
                  <TagListInput
                    items={form.global.listen_on}
                    onChange={(list) => updateSection('global', { listen_on: list })}
                    placeholder="any or 10.0.14.85"
                    emptyText="Defaults to any"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-2">
                    Listen On (IPv6)
                  </label>
                  <TagListInput
                    items={form.global.listen_on_v6}
                    onChange={(list) => updateSection('global', { listen_on_v6: list })}
                    placeholder="any or none"
                    emptyText="Defaults to any"
                  />
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      {section === 'internal' && form.internal && (
        <>
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 bg-slate-50">
              <h3 className="text-sm font-semibold text-slate-900">Internal Network ACL</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Client subnets matched by <code className="font-mono">acl "internal-nets"</code> in <code className="font-mono">named.conf.view</code>
              </p>
            </div>
            <div className="p-5">
              <TagListInput
                items={form.internal.internal_nets}
                onChange={(list) => updateSection('internal', { internal_nets: list })}
                placeholder="e.g. 10.0.10.0/24 or 192.168.25.0/24"
                emptyText="At least one internal subnet is required"
              />
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 bg-slate-50">
              <h3 className="text-sm font-semibold text-slate-900">Internal View Policy & Forwarders</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Overrides applied only to <code className="font-mono">view "internal"</code>
              </p>
            </div>
            <div className="p-5 space-y-5">
              <ToggleSwitch
                checked={form.internal.recursion}
                onChange={(val) => updateSection('internal', { recursion: val })}
                label="Enable Recursion (Internal)"
                description="Allow internal clients to resolve external internet domains"
              />

              <div className="pt-3 border-t border-slate-100">
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-2">
                  Internal View Forwarders (Optional Override)
                </label>
                <TagListInput
                  items={form.internal.forwarders}
                  onChange={(list) => updateSection('internal', { forwarders: list })}
                  placeholder="Leave empty to inherit from Global Config"
                  emptyText="Inheriting forwarders from Global Config."
                  presets={FORWARDER_PRESETS}
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-3 border-t border-slate-100">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                    Internal Forward Mode
                  </label>
                  <select
                    value={form.internal.forward_mode}
                    onChange={(e) => updateSection('internal', { forward_mode: e.target.value })}
                    disabled={form.internal.forwarders.length === 0}
                    className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none disabled:bg-slate-100 disabled:text-slate-400"
                  >
                    <option value="first">first</option>
                    <option value="only">only</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-2">
                    Internal Allow Query (Optional Override)
                  </label>
                  <TagListInput
                    items={form.internal.allow_query}
                    onChange={(list) => updateSection('internal', { allow_query: list })}
                    placeholder="Leave empty to inherit Global"
                    emptyText="Inheriting allow-query from Global Config."
                  />
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      {section === 'external' && form.external && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 bg-slate-50">
            <h3 className="text-sm font-semibold text-slate-900">External View Policy & Forwarders</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Overrides applied only to <code className="font-mono">view "external"</code>
            </p>
          </div>
          <div className="p-5 space-y-5">
            <ToggleSwitch
              checked={form.external.recursion}
              onChange={(val) => updateSection('external', { recursion: val })}
              label="Enable Recursion (External)"
              description="Recommended OFF for public-facing authoritative DNS views"
            />

            {form.external.recursion && (
              <div className="px-4 py-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                Security Warning: Enabling recursion on the external view allows public clients to use this server as an open DNS resolver, which can be abused for DNS amplification attacks.
              </div>
            )}

            <div className="pt-3 border-t border-slate-100">
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-2">
                External View Forwarders (Optional Override)
              </label>
              <TagListInput
                items={form.external.forwarders}
                onChange={(list) => updateSection('external', { forwarders: list })}
                placeholder="Leave empty to inherit from Global Config"
                emptyText="Inheriting forwarders from Global Config (unused when recursion is off)."
                presets={FORWARDER_PRESETS}
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-3 border-t border-slate-100">
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                  External Forward Mode
                </label>
                <select
                  value={form.external.forward_mode}
                  onChange={(e) => updateSection('external', { forward_mode: e.target.value })}
                  disabled={form.external.forwarders.length === 0}
                  className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none disabled:bg-slate-100 disabled:text-slate-400"
                >
                  <option value="first">first</option>
                  <option value="only">only</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-2">
                  External Allow Query (Optional Override)
                </label>
                <TagListInput
                  items={form.external.allow_query}
                  onChange={(list) => updateSection('external', { allow_query: list })}
                  placeholder="Leave empty to inherit Global (any)"
                  emptyText="Inheriting allow-query from Global Config."
                />
              </div>
            </div>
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
