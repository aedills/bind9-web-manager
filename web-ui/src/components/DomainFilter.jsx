import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { apiRequest } from '../utils/api';
import { confirmAction } from '../utils/swal';

const ACTION_BADGE = {
  default: 'bg-indigo-50 text-indigo-700 ring-indigo-600/20',
  nxdomain: 'bg-slate-100 text-slate-700 ring-slate-600/20',
  redirect_ip: 'bg-amber-50 text-amber-700 ring-amber-600/20',
  redirect_domain: 'bg-sky-50 text-sky-700 ring-sky-600/20'
};

const ACTION_LABEL = {
  default: 'Default',
  nxdomain: 'NXDOMAIN',
  redirect_ip: 'Redirect IP',
  redirect_domain: 'Redirect Domain'
};

const ToggleSwitch = ({ checked, onChange, disabled, label, description }) => (
  <div className="flex items-center justify-between gap-4">
    <div>
      <p className="text-sm font-semibold text-slate-900">{label}</p>
      {description && <p className="text-xs text-slate-500 mt-0.5">{description}</p>}
    </div>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors disabled:opacity-50 ${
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

const DomainFilter = ({ token, onLogout, onNotify, serviceInfo }) => {
  const [subTab, setSubTab] = useState('custom');
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(false);

  const [policyForm, setPolicyForm] = useState({
    custom_enabled: false,
    ads_enabled: false,
    default_action: 'nxdomain',
    default_target: ''
  });
  const [savingPolicy, setSavingPolicy] = useState(false);

  const [customInput, setCustomInput] = useState('');
  const [customSubdomains, setCustomSubdomains] = useState(true);
  const [customAction, setCustomAction] = useState('default');
  const [customTarget, setCustomTarget] = useState('');
  const [addingCustom, setAddingCustom] = useState(false);
  const [customSearch, setCustomSearch] = useState('');

  const [whitelistInput, setWhitelistInput] = useState('');
  const [whitelistSubdomains, setWhitelistSubdomains] = useState(true);
  const [addingWhitelist, setAddingWhitelist] = useState(false);
  const [whitelistSearch, setWhitelistSearch] = useState('');

  const [feeds, setFeeds] = useState([]);
  const [newFeedName, setNewFeedName] = useState('');
  const [newFeedUrl, setNewFeedUrl] = useState('');
  const [savingFeeds, setSavingFeeds] = useState(false);
  const [syncingAds, setSyncingAds] = useState(false);
  const [retransferring, setRetransferring] = useState(false);

  const domainHint = serviceInfo?.domain ? `block.${serviceInfo.domain}.` : 'block.contoh.com.';

  const applyStatus = (data) => {
    setStatus(data);
    setPolicyForm({
      custom_enabled: Boolean(data.custom_enabled),
      ads_enabled: Boolean(data.ads_enabled),
      default_action: data.default_action || 'nxdomain',
      default_target: data.default_target || ''
    });
    setFeeds(data.ads_feeds || []);
  };

  const fetchStatus = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiRequest('/api/rpz/status', {
        token,
        onUnauthorized: onLogout
      });
      applyStatus(data);
    } catch (err) {
      onNotify('error', err.message);
    } finally {
      setLoading(false);
    }
  }, [token, onLogout, onNotify]);

  useEffect(() => {
    fetchStatus();
  }, [fetchStatus]);

  const readOnly = Boolean(status?.read_only);

  const handleSavePolicy = async (overridePatch = null) => {
    if (readOnly) return;
    const payload = overridePatch ? { ...policyForm, ...overridePatch } : policyForm;
    setSavingPolicy(true);
    try {
      const res = await apiRequest('/api/rpz/settings', {
        method: 'PUT',
        token,
        onUnauthorized: onLogout,
        body: payload
      });
      applyStatus(res.status);
      onNotify('success', 'Filter policy updated and applied.');
    } catch (err) {
      onNotify('error', err.message);
    } finally {
      setSavingPolicy(false);
    }
  };

  const handleAddCustom = async (e) => {
    e.preventDefault();
    if (readOnly || !customInput.trim()) return;
    setAddingCustom(true);
    try {
      const res = await apiRequest('/api/rpz/custom', {
        method: 'POST',
        token,
        onUnauthorized: onLogout,
        body: {
          domains: customInput,
          include_subdomains: customSubdomains,
          action: customAction,
          target: customTarget
        }
      });
      applyStatus(res.status);
      setCustomInput('');
      setCustomTarget('');
      const count = res.added ? res.added.length : 1;
      onNotify('success', `Added ${count} domain${count === 1 ? '' : 's'} to blocklist.`);
    } catch (err) {
      onNotify('error', err.message);
    } finally {
      setAddingCustom(false);
    }
  };

  const handleDeleteCustom = async (domain) => {
    if (readOnly) return;
    const ok = await confirmAction({
      title: 'Remove Blocked Domain?',
      text: `Unblock "${domain}" from the custom blocklist?`,
      confirmText: 'Remove',
      danger: true
    });
    if (!ok) return;
    try {
      const res = await apiRequest('/api/rpz/custom', {
        method: 'DELETE',
        token,
        onUnauthorized: onLogout,
        body: { domain }
      });
      applyStatus(res.status);
      onNotify('success', `Removed ${domain} from blocklist.`);
    } catch (err) {
      onNotify('error', err.message);
    }
  };

  const handleAddWhitelist = async (e) => {
    e.preventDefault();
    if (readOnly || !whitelistInput.trim()) return;
    setAddingWhitelist(true);
    try {
      const res = await apiRequest('/api/rpz/whitelist', {
        method: 'POST',
        token,
        onUnauthorized: onLogout,
        body: {
          domains: whitelistInput,
          include_subdomains: whitelistSubdomains
        }
      });
      applyStatus(res.status);
      setWhitelistInput('');
      const count = res.added ? res.added.length : 1;
      onNotify('success', `Added ${count} domain${count === 1 ? '' : 's'} to whitelist.`);
    } catch (err) {
      onNotify('error', err.message);
    } finally {
      setAddingWhitelist(false);
    }
  };

  const handleDeleteWhitelist = async (domain) => {
    if (readOnly) return;
    const ok = await confirmAction({
      title: 'Remove Whitelisted Domain?',
      text: `Remove "${domain}" from the whitelist?`,
      confirmText: 'Remove',
      danger: true
    });
    if (!ok) return;
    try {
      const res = await apiRequest('/api/rpz/whitelist', {
        method: 'DELETE',
        token,
        onUnauthorized: onLogout,
        body: { domain }
      });
      applyStatus(res.status);
      onNotify('success', `Removed ${domain} from whitelist.`);
    } catch (err) {
      onNotify('error', err.message);
    }
  };

  const handleToggleFeed = (id) => {
    setFeeds((prev) => prev.map((f) => (f.id === id ? { ...f, enabled: !f.enabled } : f)));
  };

  const handleAddFeed = (e) => {
    e.preventDefault();
    const url = newFeedUrl.trim();
    if (!url) return;
    const name = newFeedName.trim() || `Custom Feed ${feeds.length + 1}`;
    setFeeds((prev) => [
      ...prev,
      { id: `custom-${Date.now()}`, name, url, enabled: true, custom: true }
    ]);
    setNewFeedName('');
    setNewFeedUrl('');
  };

  const handleRemoveFeed = (id) => {
    setFeeds((prev) => prev.filter((f) => f.id !== id));
  };

  const handleSaveFeeds = async () => {
    setSavingFeeds(true);
    try {
      const res = await apiRequest('/api/rpz/ads/feeds', {
        method: 'PUT',
        token,
        onUnauthorized: onLogout,
        body: { feeds }
      });
      applyStatus(res.status);
      onNotify('success', 'Ad blocklist feeds saved.');
    } catch (err) {
      onNotify('error', err.message);
    } finally {
      setSavingFeeds(false);
    }
  };

  const handleSyncAds = async () => {
    setSyncingAds(true);
    try {
      await apiRequest('/api/rpz/ads/feeds', {
        method: 'PUT',
        token,
        onUnauthorized: onLogout,
        body: { feeds }
      });
      const res = await apiRequest('/api/rpz/ads/sync', {
        method: 'POST',
        token,
        onUnauthorized: onLogout
      });
      applyStatus(res.status);
      if (res.errors && res.errors.length > 0) {
        onNotify('warning', `Synced ${res.domain_count.toLocaleString()} domains with ${res.errors.length} feed warning(s).`);
      } else {
        onNotify('success', `Synced ${res.domain_count.toLocaleString()} ad domains.`);
      }
    } catch (err) {
      onNotify('error', err.message);
    } finally {
      setSyncingAds(false);
    }
  };

  const handleRetransferRpz = async () => {
    setRetransferring(true);
    try {
      await apiRequest('/api/rpz/retransfer', {
        method: 'POST',
        token,
        onUnauthorized: onLogout
      });
      onNotify('success', 'Requested RPZ zone retransfer from master.');
      setTimeout(() => fetchStatus(), 1000);
    } catch (err) {
      onNotify('error', err.message);
    } finally {
      setRetransferring(false);
    }
  };

  const filteredCustom = useMemo(() => {
    const list = status?.custom_rules || [];
    if (!customSearch.trim()) return list;
    const q = customSearch.toLowerCase();
    return list.filter((r) => r.domain.includes(q) || (r.target || '').toLowerCase().includes(q));
  }, [status, customSearch]);

  const filteredWhitelist = useMemo(() => {
    const list = status?.whitelist || [];
    if (!whitelistSearch.trim()) return list;
    const q = whitelistSearch.toLowerCase();
    return list.filter((w) => w.domain.includes(q));
  }, [status, whitelistSearch]);

  if (loading && !status) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-12 text-center shadow-sm">
        <div className="inline-block animate-spin rounded-full h-7 w-7 border-2 border-slate-200 border-t-indigo-600"></div>
        <p className="mt-2 text-slate-500 text-sm">Loading domain filter...</p>
      </div>
    );
  }

  if (!status) return null;

  const customCount = (status.custom_rules || []).length;
  const whitelistCount = (status.whitelist || []).length;
  const adsCount = status.ads_domain_count || 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="bg-white rounded-xl border border-slate-200 p-1 inline-flex flex-wrap shadow-sm">
          <button
            type="button"
            onClick={() => setSubTab('custom')}
            className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
              subTab === 'custom' ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Custom Blocklist ({customCount})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('ads')}
            className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
              subTab === 'ads' ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Ad Blocker ({adsCount.toLocaleString()})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('whitelist')}
            className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
              subTab === 'whitelist' ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Whitelist ({whitelistCount})
          </button>
        </div>

        {readOnly && (
          <button
            type="button"
            onClick={handleRetransferRpz}
            disabled={retransferring}
            className="px-4 py-2 rounded-lg text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 shadow-sm transition-colors"
          >
            {retransferring ? 'Transferring...' : 'Force Retransfer RPZ'}
          </button>
        )}
      </div>

      {readOnly && (
        <div className="px-4 py-3 rounded-xl bg-sky-50 border border-sky-200 text-sky-900 text-xs">
          Running in <strong className="font-mono">{status.role}</strong> mode. RPZ filter lists are read-only and synced automatically from the master server via <code className="font-mono">internal-key</code>.
        </div>
      )}

      {subTab === 'custom' && (
        <div className="space-y-6">
          {!readOnly && (
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 bg-slate-50">
                <h3 className="text-sm font-semibold text-slate-900">Custom Blocklist Policy</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Configure enable status and default redirect action for blocked domains on the internal view
                </p>
              </div>
              <div className="p-5 space-y-5">
                <ToggleSwitch
                  checked={policyForm.custom_enabled}
                  onChange={(val) => {
                    setPolicyForm((prev) => ({ ...prev, custom_enabled: val }));
                    handleSavePolicy({ custom_enabled: val });
                  }}
                  disabled={savingPolicy}
                  label="Enable Custom Blocklist (rpz.custom)"
                  description="Intercept matching internal DNS queries before forwarding upstream"
                />

                <div className="grid grid-cols-1 md:grid-cols-12 gap-4 pt-4 border-t border-slate-100 items-end">
                  <div className="md:col-span-4">
                    <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                      Default Block Action
                    </label>
                    <select
                      value={policyForm.default_action}
                      onChange={(e) => setPolicyForm((prev) => ({ ...prev, default_action: e.target.value, default_target: '' }))}
                      className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
                    >
                      <option value="nxdomain">NXDOMAIN (Domain Not Found)</option>
                      <option value="redirect_ip">Redirect to IP Address</option>
                      <option value="redirect_domain">Redirect to Domain</option>
                    </select>
                  </div>

                  {policyForm.default_action !== 'nxdomain' && (
                    <div className="md:col-span-5">
                      <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                        {policyForm.default_action === 'redirect_ip' ? 'Default Target IPv4' : 'Default Target Domain'}
                      </label>
                      <input
                        type="text"
                        value={policyForm.default_target}
                        onChange={(e) => setPolicyForm((prev) => ({ ...prev, default_target: e.target.value }))}
                        placeholder={policyForm.default_action === 'redirect_ip' ? '10.0.14.85' : domainHint}
                        className="block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
                      />
                    </div>
                  )}

                  <div className="md:col-span-3">
                    <button
                      type="button"
                      onClick={() => handleSavePolicy()}
                      disabled={savingPolicy}
                      className="w-full px-4 py-2 rounded-lg text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 shadow-sm transition-colors"
                    >
                      {savingPolicy ? 'Saving...' : 'Save Policy'}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {!readOnly && (
            <form onSubmit={handleAddCustom} className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 bg-slate-50">
                <h3 className="text-sm font-semibold text-slate-900">Add Domain(s) to Blocklist</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Enter one or multiple domains separated by new lines or commas
                </p>
              </div>
              <div className="p-5 space-y-4">
                <textarea
                  rows={2}
                  value={customInput}
                  onChange={(e) => setCustomInput(e.target.value)}
                  placeholder="example-bad.com&#10;ads.example.net"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
                  required
                />

                <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
                  <div className="md:col-span-4">
                    <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                      Rule Action
                    </label>
                    <select
                      value={customAction}
                      onChange={(e) => {
                        setCustomAction(e.target.value);
                        setCustomTarget('');
                      }}
                      className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
                    >
                      <option value="default">Use Default ({ACTION_LABEL[policyForm.default_action]})</option>
                      <option value="nxdomain">NXDOMAIN</option>
                      <option value="redirect_ip">Redirect to IP</option>
                      <option value="redirect_domain">Redirect to Domain</option>
                    </select>
                  </div>

                  {(customAction === 'redirect_ip' || customAction === 'redirect_domain') && (
                    <div className="md:col-span-4">
                      <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                        {customAction === 'redirect_ip' ? 'Target IPv4' : 'Target Domain'}
                      </label>
                      <input
                        type="text"
                        value={customTarget}
                        onChange={(e) => setCustomTarget(e.target.value)}
                        placeholder={customAction === 'redirect_ip' ? '10.0.14.85' : domainHint}
                        className="block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
                        required
                      />
                    </div>
                  )}

                  <div className="md:col-span-4 flex flex-wrap items-center justify-between gap-3">
                    <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={customSubdomains}
                        onChange={(e) => setCustomSubdomains(e.target.checked)}
                        className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                      />
                      <span>Include <code className="font-mono">*.subdomains</code></span>
                    </label>
                    <button
                      type="submit"
                      disabled={addingCustom}
                      className="px-4 py-2 rounded-lg text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 shadow-sm transition-colors"
                    >
                      {addingCustom ? 'Adding...' : '+ Block Domain'}
                    </button>
                  </div>
                </div>
              </div>
            </form>
          )}

          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs font-semibold text-slate-600 uppercase tracking-wider">
                Blocked Domains ({filteredCustom.length})
              </span>
              <input
                type="text"
                placeholder="Search blocked domains..."
                value={customSearch}
                onChange={(e) => setCustomSearch(e.target.value)}
                className="w-full sm:w-64 px-3 py-1.5 text-sm rounded-lg border border-slate-300 bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
              />
            </div>

            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">Domain</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">Action</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">Target</th>
                    {!readOnly && (
                      <th className="px-4 py-3 text-right text-xs font-semibold text-slate-500 uppercase tracking-wider w-28">Actions</th>
                    )}
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-slate-100">
                  {filteredCustom.length === 0 ? (
                    <tr>
                      <td colSpan={readOnly ? 3 : 4} className="px-4 py-10 text-center text-sm text-slate-500">
                        No custom blocked domains configured.
                      </td>
                    </tr>
                  ) : (
                    filteredCustom.map((rule) => {
                      const effectiveTarget =
                        rule.action === 'default'
                          ? (policyForm.default_target || 'NXDOMAIN')
                          : (rule.target || 'NXDOMAIN');
                      return (
                        <tr key={rule.domain} className="hover:bg-slate-50/80">
                          <td className="px-4 py-3 text-sm font-mono font-medium text-slate-800">
                            {rule.domain}
                            {rule.include_subdomains && (
                              <span className="ml-2 px-1.5 py-0.5 rounded text-[11px] bg-slate-100 text-slate-600">
                                + *.sub
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-semibold ring-1 ring-inset ${ACTION_BADGE[rule.action] || ACTION_BADGE.nxdomain}`}>
                              {ACTION_LABEL[rule.action] || rule.action}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-sm font-mono text-slate-600">
                            {effectiveTarget}
                          </td>
                          {!readOnly && (
                            <td className="px-4 py-3 text-right">
                              <button
                                onClick={() => handleDeleteCustom(rule.domain)}
                                className="px-2.5 py-1 rounded-md text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 transition-colors"
                              >
                                Remove
                              </button>
                            </td>
                          )}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {subTab === 'ads' && (
        <div className="space-y-6">
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Ad & Tracker Blocker (rpz.ads)</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Automatically blocks ad and tracker domains with NXDOMAIN before forwarding upstream
                </p>
              </div>
              {!readOnly && (
                <button
                  type="button"
                  onClick={handleSyncAds}
                  disabled={syncingAds}
                  className="px-4 py-2 rounded-lg text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 shadow-sm transition-colors"
                >
                  {syncingAds ? 'Syncing Feeds...' : 'Sync Feeds Now'}
                </button>
              )}
            </div>
            <div className="p-5 space-y-5">
              {!readOnly && (
                <ToggleSwitch
                  checked={policyForm.ads_enabled}
                  onChange={(val) => {
                    setPolicyForm((prev) => ({ ...prev, ads_enabled: val }));
                    handleSavePolicy({ ads_enabled: val });
                  }}
                  disabled={savingPolicy}
                  label="Enable Ad Blocker"
                  description="Apply synced adblock feed domains to the internal view (synced automatically to slave-internal)"
                />
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-slate-100">
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-4">
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Blocked Ad Domains</p>
                  <p className="text-2xl font-bold text-slate-900 mt-1 font-mono">{adsCount.toLocaleString()}</p>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-4">
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Last Feed Sync</p>
                  <p className="text-sm font-semibold text-slate-800 mt-2 font-mono">
                    {status.ads_last_sync ? new Date(status.ads_last_sync).toLocaleString() : 'Never synced'}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {!readOnly && (
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Blocklist Feeds</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Select preset adblock lists or add custom hosts/domain list URLs
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleSaveFeeds}
                  disabled={savingFeeds}
                  className="px-3.5 py-1.5 rounded-lg text-xs font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 disabled:opacity-50"
                >
                  {savingFeeds ? 'Saving...' : 'Save Feeds'}
                </button>
              </div>

              <div className="divide-y divide-slate-100">
                {feeds.map((feed) => (
                  <div key={feed.id} className="px-5 py-3.5 flex items-center justify-between gap-4">
                    <label className="flex items-start gap-3 cursor-pointer min-w-0">
                      <input
                        type="checkbox"
                        checked={Boolean(feed.enabled)}
                        onChange={() => handleToggleFeed(feed.id)}
                        className="mt-1 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900">{feed.name}</p>
                        <p className="text-xs font-mono text-slate-400 truncate">{feed.url}</p>
                      </div>
                    </label>
                    {feed.custom && (
                      <button
                        type="button"
                        onClick={() => handleRemoveFeed(feed.id)}
                        className="shrink-0 px-2.5 py-1 rounded-md text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                ))}
              </div>

              <form onSubmit={handleAddFeed} className="p-5 border-t border-slate-200 bg-slate-50/60 grid grid-cols-1 md:grid-cols-12 gap-3">
                <input
                  type="text"
                  value={newFeedName}
                  onChange={(e) => setNewFeedName(e.target.value)}
                  placeholder="Custom feed name"
                  className="md:col-span-4 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
                />
                <input
                  type="url"
                  value={newFeedUrl}
                  onChange={(e) => setNewFeedUrl(e.target.value)}
                  placeholder="https://example.com/blocklist.txt"
                  className="md:col-span-6 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
                  required
                />
                <button
                  type="submit"
                  className="md:col-span-2 px-3 py-2 rounded-lg text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 transition-colors"
                >
                  + Add Feed
                </button>
              </form>
            </div>
          )}
        </div>
      )}

      {subTab === 'whitelist' && (
        <div className="space-y-6">
          {!readOnly && (
            <form onSubmit={handleAddWhitelist} className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 bg-slate-50">
                <h3 className="text-sm font-semibold text-slate-900">Add Whitelist Exception (rpz-passthru)</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Whitelisted domains always bypass both the Custom Blocklist and Ad Blocker
                </p>
              </div>
              <div className="p-5 space-y-4">
                <textarea
                  rows={2}
                  value={whitelistInput}
                  onChange={(e) => setWhitelistInput(e.target.value)}
                  placeholder="allowed-domain.com"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
                  required
                />
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={whitelistSubdomains}
                      onChange={(e) => setWhitelistSubdomains(e.target.checked)}
                      className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    <span>Include <code className="font-mono">*.subdomains</code></span>
                  </label>
                  <button
                    type="submit"
                    disabled={addingWhitelist}
                    className="px-4 py-2 rounded-lg text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 shadow-sm transition-colors"
                  >
                    {addingWhitelist ? 'Adding...' : '+ Add to Whitelist'}
                  </button>
                </div>
              </div>
            </form>
          )}

          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs font-semibold text-slate-600 uppercase tracking-wider">
                Whitelisted Domains ({filteredWhitelist.length})
              </span>
              <input
                type="text"
                placeholder="Search whitelist..."
                value={whitelistSearch}
                onChange={(e) => setWhitelistSearch(e.target.value)}
                className="w-full sm:w-64 px-3 py-1.5 text-sm rounded-lg border border-slate-300 bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
              />
            </div>

            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">Domain</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">Policy</th>
                    {!readOnly && (
                      <th className="px-4 py-3 text-right text-xs font-semibold text-slate-500 uppercase tracking-wider w-28">Actions</th>
                    )}
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-slate-100">
                  {filteredWhitelist.length === 0 ? (
                    <tr>
                      <td colSpan={readOnly ? 2 : 3} className="px-4 py-10 text-center text-sm text-slate-500">
                        No whitelisted domains configured.
                      </td>
                    </tr>
                  ) : (
                    filteredWhitelist.map((item) => (
                      <tr key={item.domain} className="hover:bg-slate-50/80">
                        <td className="px-4 py-3 text-sm font-mono font-medium text-slate-800">
                          {item.domain}
                          {item.include_subdomains && (
                            <span className="ml-2 px-1.5 py-0.5 rounded text-[11px] bg-slate-100 text-slate-600">
                              + *.sub
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-semibold bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
                            PASSTHRU
                          </span>
                        </td>
                        {!readOnly && (
                          <td className="px-4 py-3 text-right">
                            <button
                              onClick={() => handleDeleteWhitelist(item.domain)}
                              className="px-2.5 py-1 rounded-md text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 transition-colors"
                            >
                              Remove
                            </button>
                          </td>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default DomainFilter;
