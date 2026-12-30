import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Routes, Route, Navigate, NavLink, useLocation } from 'react-router-dom';
import RecordTable from './components/RecordTable';
import RecordModal from './components/RecordModal';
import ServerSettings from './components/ServerSettings';
import DomainFilter from './components/DomainFilter';
import ClusterNodes from './components/ClusterNodes';
import ConfigEditor from './components/ConfigEditor';
import ServicePanel from './components/ServicePanel';
import { apiRequest } from './utils/api';
import { showToast, confirmAction } from './utils/swal';

const NavIcon = ({ id, active }) => {
  const cls = `w-4 h-4 shrink-0 transition-colors ${active ? 'text-white' : 'text-slate-400 group-hover:text-slate-200'}`;
  if (id === 'records') {
    return (
      <svg className={cls} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 21a9 9 0 100-18 9 9 0 000 18z" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M3.6 9h16.8M3.6 15h16.8M12 3a15.3 15.3 0 014 9 15.3 15.3 0 01-4 9 15.3 15.3 0 01-4-9 15.3 15.3 0 014-9z" />
      </svg>
    );
  }
  if (id === 'settings') {
    return (
      <svg className={cls} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 6h9.75M10.5 6a1.5 1.5 0 11-3 0m3 0a1.5 1.5 0 10-3 0M3.75 6H7.5m3 12h9.75m-9.75 0a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m-3.75 0H7.5m9-6h3.75m-3.75 0a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m-9.75 0h9.75" />
      </svg>
    );
  }
  if (id === 'filter') {
    return (
      <svg className={cls} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z" />
      </svg>
    );
  }
  if (id === 'nodes') {
    return (
      <svg className={cls} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M5.25 14.25h13.5m-13.5 0a3 3 0 01-3-3m3 3a3 3 0 100 6h13.5a3 3 0 100-6m-16.5-3a3 3 0 013-3h13.5a3 3 0 013 3m-19.5 0a4.5 4.5 0 01.9-2.7L5.737 5.1a3.375 3.375 0 012.7-1.35h7.126c1.062 0 2.062.5 2.7 1.35l2.587 3.45a4.5 4.5 0 01.9 2.7m0 0a3 3 0 01-3 3m0 3h.008v.008h-.008v-.008zm0-6h.008v.008h-.008v-.008zm-3 6h.008v.008h-.008v-.008zm0-6h.008v.008h-.008v-.008z" />
      </svg>
    );
  }
  if (id === 'configs') {
    return (
      <svg className={cls} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />
      </svg>
    );
  }
  return (
    <svg className={cls} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M6.75 7.5l3 2.25-3 2.25m4.5 0h3m-9 8.25h13.5A2.25 2.25 0 0021 18V6a2.25 2.25 0 00-2.25-2.25H5.25A2.25 2.25 0 003 6v12a2.25 2.25 0 002.25 2.25z" />
    </svg>
  );
};

const ROLE_BADGE = {
  primary: { label: 'Primary', style: 'bg-indigo-500/20 text-indigo-300 border-indigo-400/30' },
  master: { label: 'Primary', style: 'bg-indigo-500/20 text-indigo-300 border-indigo-400/30' },
  'node-internal': { label: 'Internal Node', style: 'bg-sky-500/20 text-sky-300 border-sky-400/30' },
  'slave-internal': { label: 'Internal Node', style: 'bg-sky-500/20 text-sky-300 border-sky-400/30' },
  'node-external': { label: 'External Node', style: 'bg-amber-500/20 text-amber-300 border-amber-400/30' },
  'slave-external': { label: 'External Node', style: 'bg-amber-500/20 text-amber-300 border-amber-400/30' }
};

const RecordsPage = ({ view, token, onLogout, notify, serviceInfo, onStatusChange }) => {
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [retransferring, setRetransferring] = useState(false);
  const [error, setError] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [currentRecord, setCurrentRecord] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');

  const isNode = Boolean(serviceInfo?.is_node ?? serviceInfo?.is_slave);
  const readOnly = Boolean(serviceInfo?.read_only);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(searchQuery), 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const fetchRecords = useCallback(async () => {
    if (!serviceInfo) return;
    setLoading(true);
    setError(null);
    try {
      const q = debouncedQuery ? `&q=${encodeURIComponent(debouncedQuery)}` : '';
      const data = await apiRequest(`/api/record/list?view=${view}${q}`, {
        token,
        onUnauthorized: onLogout
      });
      setRecords(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [serviceInfo, view, debouncedQuery, token, onLogout]);

  useEffect(() => {
    fetchRecords();
  }, [fetchRecords]);

  const handleAdd = () => {
    if (readOnly) return;
    setCurrentRecord(null);
    setIsModalOpen(true);
  };

  const handleEdit = (record) => {
    if (readOnly) return;
    setCurrentRecord(record);
    setIsModalOpen(true);
  };

  const handleDelete = async (record) => {
    if (readOnly) return;
    const confirmed = await confirmAction({
      title: 'Delete DNS Record?',
      text: `Remove ${record.type} record "${record.name}" (${record.content}) from ${view} view?`,
      confirmText: 'Yes, Delete',
      danger: true
    });
    if (!confirmed) return;
    try {
      await apiRequest('/api/record/delete', {
        method: 'POST',
        token,
        onUnauthorized: onLogout,
        body: {
          view,
          name: record.name,
          type: record.type,
          content: record.content
        }
      });
      notify('success', `Deleted ${record.type} record ${record.name}.`);
      fetchRecords();
    } catch (err) {
      notify('error', err.message);
    }
  };

  const handleSave = async (formData) => {
    if (readOnly) return;
    setSaving(true);
    try {
      let path = '/api/record/add';
      let method = 'POST';
      let body = { view, ...formData };

      if (currentRecord) {
        path = '/api/record/update';
        method = 'PUT';
        body = {
          view,
          original: {
            name: currentRecord.name,
            type: currentRecord.type,
            content: currentRecord.content
          },
          new: formData
        };
      }

      await apiRequest(path, {
        method,
        token,
        onUnauthorized: onLogout,
        body
      });

      setIsModalOpen(false);
      notify('success', currentRecord ? 'Record updated.' : 'Record added.');
      fetchRecords();
    } catch (err) {
      notify('error', err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleQuickReload = async () => {
    try {
      await apiRequest('/api/service/reload', {
        method: 'POST',
        token,
        onUnauthorized: onLogout,
        body: { view }
      });
      notify('success', `Reloaded ${view} zone.`);
      onStatusChange('online');
    } catch (err) {
      notify('error', err.message);
    }
  };

  const handleRetransfer = async () => {
    setRetransferring(true);
    try {
      await apiRequest('/api/service/retransfer', {
        method: 'POST',
        token,
        onUnauthorized: onLogout,
        body: { view, reverse: false }
      });
      notify('success', `Requested zone retransfer from primary for ${view} view.`);
      onStatusChange('online');
      setTimeout(() => fetchRecords(), 1000);
    } catch (err) {
      notify('error', err.message);
    } finally {
      setRetransferring(false);
    }
  };

  return (
    <>
      <div className="mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-2xl font-bold text-slate-900">DNS Records</h2>
            <span className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-semibold capitalize ${
              view === 'internal'
                ? 'bg-indigo-100 text-indigo-800'
                : 'bg-amber-100 text-amber-800'
            }`}>
              {view} View
            </span>
          </div>
          <p className="text-sm text-slate-500 mt-0.5">
            {isNode
              ? `Read-only ${view} zone synced from primary (${serviceInfo?.primary_ip || serviceInfo?.master_ip || 'configured primary'})`
              : `Manage ${view} zone records and automatic PTR entries`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isNode ? (
            <button
              onClick={handleRetransfer}
              disabled={retransferring}
              className="px-4 py-2 rounded-lg text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 shadow-sm transition-colors"
            >
              {retransferring ? 'Transferring...' : 'Force Retransfer'}
            </button>
          ) : (
            <>
              <button
                onClick={handleQuickReload}
                className="px-3.5 py-2 rounded-lg text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 shadow-sm transition-colors"
              >
                Reload Zone
              </button>
              <button
                onClick={handleAdd}
                className="px-4 py-2 rounded-lg text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 shadow-sm transition-colors"
              >
                + Add Record
              </button>
            </>
          )}
        </div>
      </div>

      {isNode && (
        <div className="mb-5 px-4 py-3 rounded-xl bg-sky-50 border border-sky-200 text-sky-900 text-xs">
          This server is running as a <strong className="font-mono">{serviceInfo?.role}</strong>. DNS records are read-only and automatically synchronized from the primary server via TSIG-authenticated AXFR/IXFR.
        </div>
      )}

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-3 text-sm mb-5">
          {error}
        </div>
      )}

      <RecordTable
        records={records}
        onEdit={handleEdit}
        onDelete={handleDelete}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        loading={loading}
        readOnly={readOnly}
      />

      {!readOnly && (
        <RecordModal
          isOpen={isModalOpen}
          onClose={() => setIsModalOpen(false)}
          record={currentRecord}
          onSave={handleSave}
          view={view}
          saving={saving}
          domain={serviceInfo?.domain}
        />
      )}
    </>
  );
};

const Dashboard = ({ token, onLogout }) => {
  const location = useLocation();
  const [serviceInfo, setServiceInfo] = useState(null);
  const [serviceStatus, setServiceStatus] = useState('checking');
  const [openGroups, setOpenGroups] = useState({
    records: true,
    settings: false,
    filter: false
  });

  const notify = useCallback((type, message) => {
    showToast(type, message);
  }, []);

  const fetchServiceInfo = useCallback(async () => {
    try {
      const info = await apiRequest('/api/service/info', { token, onUnauthorized: onLogout });
      setServiceInfo(info);
    } catch (err) {
      notify('error', err.message);
    }
  }, [token, onLogout, notify]);

  const checkServiceHealth = useCallback(async () => {
    try {
      await apiRequest('/api/service/status', { token, onUnauthorized: onLogout });
      setServiceStatus('online');
    } catch {
      setServiceStatus('offline');
    }
  }, [token, onLogout]);

  useEffect(() => {
    fetchServiceInfo();
    checkServiceHealth();
  }, [fetchServiceInfo, checkServiceHealth]);

  useEffect(() => {
    const p = location.pathname;
    setOpenGroups((prev) => ({
      ...prev,
      records: prev.records || p.startsWith('/records'),
      settings: prev.settings || p.startsWith('/settings'),
      filter: prev.filter || p.startsWith('/filter')
    }));
  }, [location.pathname]);

  const allowedViews = serviceInfo?.allowed_views || ['internal', 'external'];
  const defaultView = allowedViews[0] || 'internal';
  const isPrimary = serviceInfo ? Boolean(serviceInfo.is_primary ?? serviceInfo.is_master) : true;
  const isExternalNode = serviceInfo?.role === 'node-external' || serviceInfo?.role === 'slave-external';

  const menuTree = useMemo(() => {
    const items = [
      {
        id: 'records',
        label: 'DNS Records',
        basePath: '/records',
        to: `/records/${defaultView}`,
        children: allowedViews.length > 1
          ? [
              { label: 'Internal', to: '/records/internal' },
              { label: 'External', to: '/records/external' }
            ]
          : null
      },
      {
        id: 'settings',
        label: 'Server Settings',
        basePath: '/settings',
        to: '/settings/global',
        children: isPrimary
          ? [
              { label: 'Global Config', to: '/settings/global' },
              { label: 'Internal View', to: '/settings/internal' },
              { label: 'External View', to: '/settings/external' }
            ]
          : null
      }
    ];

    if (!isExternalNode) {
      items.push({
        id: 'filter',
        label: 'Domain Filter',
        basePath: '/filter',
        to: '/filter/custom',
        children: [
          { label: 'Custom Blocklist', to: '/filter/custom' },
          { label: 'Ad Blocker', to: '/filter/ads' },
          { label: 'Whitelist', to: '/filter/whitelist' }
        ]
      });
    }

    if (isPrimary) {
      items.push({
        id: 'nodes',
        label: 'Cluster Nodes',
        basePath: '/nodes',
        to: '/nodes',
        children: null
      });
    }

    items.push(
      {
        id: 'configs',
        label: 'Config Files',
        basePath: '/configs',
        to: '/configs',
        children: null
      },
      {
        id: 'service',
        label: 'Service Control',
        basePath: '/service',
        to: '/service',
        children: null
      }
    );

    return items;
  }, [allowedViews, defaultView, isPrimary, isExternalNode]);

  const handleGroupClick = (item) => {
    setOpenGroups((prev) => ({ ...prev, [item.id]: !prev[item.id] }));
  };

  const statusDot =
    serviceStatus === 'online'
      ? 'bg-emerald-400'
      : serviceStatus === 'offline'
      ? 'bg-red-400'
      : 'bg-amber-400';

  const statusLabel =
    serviceStatus === 'online'
      ? 'BIND9 Online'
      : serviceStatus === 'offline'
      ? 'BIND9 Offline'
      : 'Checking...';

  const roleBadge = ROLE_BADGE[serviceInfo?.role] || ROLE_BADGE.primary;

  const settingsHeader = {
    global: { title: 'Global Config', desc: 'Server-wide BIND9 options stored in named.conf.options' },
    internal: { title: 'Internal View Settings', desc: 'ACL and resolver overrides for view "internal"' },
    external: { title: 'External View Settings', desc: 'Resolver policy and overrides for view "external"' }
  };

  const filterHeader = {
    custom: { title: 'Custom Blocklist', desc: 'Block unwanted domains on the internal resolver via rpz.custom' },
    ads: { title: 'Ad Blocker', desc: 'Sync and enforce ad & tracker blocklist feeds via rpz.ads' },
    whitelist: { title: 'Whitelist', desc: 'Manage rpz-passthru exceptions via rpz.allow' }
  };

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col md:flex-row">
      <aside className="sticky top-0 z-30 w-full md:w-64 md:h-screen bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 text-slate-200 border-b md:border-b-0 md:border-r border-slate-800/80 flex flex-col shrink-0 shadow-xl">
        <div className="p-4 md:p-5 border-b border-slate-800/80 flex items-center justify-between md:block">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 shadow-lg shadow-indigo-950/60 flex items-center justify-center shrink-0 ring-1 ring-white/15">
              <svg className="w-5 h-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 12h14M5 12a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v4a2 2 0 01-2 2M5 12a2 2 0 00-2 2v4a2 2 0 002 2h14a2 2 0 002-2v-4a2 2 0 00-2-2m-2-4h.01M17 16h.01" />
              </svg>
            </div>
            <div className="min-w-0">
              <h1 className="text-base font-bold text-white tracking-tight leading-tight">Bind9 Manager</h1>
              <div className="flex items-center gap-1.5 mt-1">
                <span className="relative flex h-2 w-2">
                  {serviceStatus === 'online' && (
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                  )}
                  <span className={`relative inline-flex rounded-full h-2 w-2 ${statusDot}`}></span>
                </span>
                <span className="text-xs font-medium text-slate-400">{statusLabel}</span>
              </div>
            </div>
          </div>

          {serviceInfo && (
            <div className="hidden md:flex flex-col gap-1.5 mt-4 p-2.5 rounded-xl bg-white/[0.04] border border-white/[0.06]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Role</span>
                <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold border ${roleBadge.style}`}>
                  {roleBadge.label}
                </span>
              </div>
              {serviceInfo.domain && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Zone</span>
                  <span className="text-xs font-mono text-slate-200 truncate">{serviceInfo.domain}</span>
                </div>
              )}
            </div>
          )}

          <button
            onClick={onLogout}
            className="md:hidden px-3 py-1.5 rounded-lg text-xs font-medium bg-white/5 text-slate-300 hover:bg-white/10 border border-white/10"
          >
            Sign Out
          </button>
        </div>

        <div className="hidden md:block px-5 pt-4 pb-1.5">
          <span className="text-[10px] font-semibold uppercase tracking-widest text-slate-500">
            Management
          </span>
        </div>

        <nav className="px-3 py-2 flex md:flex-col gap-1 overflow-x-auto md:overflow-y-auto flex-1">
          {menuTree.map((item) => {
            const isSectionActive = location.pathname.startsWith(item.basePath);

            if (!item.children) {
              return (
                <NavLink
                  key={item.id}
                  to={item.to}
                  className={({ isActive }) =>
                    `group flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-left whitespace-nowrap transition-all ${
                      isActive
                        ? 'bg-gradient-to-r from-indigo-600 to-indigo-500 text-white shadow-md shadow-indigo-950/50 ring-1 ring-indigo-400/30'
                        : 'text-slate-300 hover:bg-white/[0.06] hover:text-white'
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      <NavIcon id={item.id} active={isActive} />
                      <span>{item.label}</span>
                    </>
                  )}
                </NavLink>
              );
            }

            const expanded = Boolean(openGroups[item.id]);
            return (
              <div key={item.id} className="shrink-0">
                <button
                  type="button"
                  onClick={() => handleGroupClick(item)}
                  className={`w-full group flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl text-sm font-medium text-left whitespace-nowrap transition-all ${
                    isSectionActive
                      ? 'bg-white/[0.08] text-white ring-1 ring-white/10'
                      : 'text-slate-300 hover:bg-white/[0.06] hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <NavIcon id={item.id} active={isSectionActive} />
                    <span>{item.label}</span>
                  </span>
                  <svg
                    className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-200 ${expanded ? 'rotate-90 text-slate-200' : ''}`}
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                  </svg>
                </button>

                {expanded && (
                  <div className="mt-1 ml-4 pl-3 border-l border-slate-800 flex md:flex-col gap-0.5">
                    {item.children.map((sub) => (
                      <NavLink
                        key={sub.to}
                        to={sub.to}
                        className={({ isActive }) =>
                          `px-3 py-2 rounded-lg text-xs font-medium whitespace-nowrap transition-all flex items-center gap-2 ${
                            isActive
                              ? 'bg-indigo-600 text-white shadow-sm'
                              : 'text-slate-400 hover:text-white hover:bg-white/[0.05]'
                          }`
                        }
                      >
                        {({ isActive }) => (
                          <>
                            <span className={`w-1.5 h-1.5 rounded-full ${isActive ? 'bg-white' : 'bg-slate-600'}`}></span>
                            <span>{sub.label}</span>
                          </>
                        )}
                      </NavLink>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        <div className="hidden md:block p-4 border-t border-slate-800/80">
          <button
            onClick={onLogout}
            className="w-full px-3.5 py-2.5 rounded-xl text-sm font-medium text-slate-300 hover:text-white bg-white/[0.04] hover:bg-red-500/15 hover:border-red-500/30 border border-white/[0.06] transition-all flex items-center justify-center gap-2"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
            </svg>
            Sign Out
          </button>
        </div>
      </aside>

      <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8">
        <div className="max-w-7xl mx-auto">
          <Routes>
            <Route path="/records" element={<Navigate to={`/records/${defaultView}`} replace />} />
            <Route
              path="/records/internal"
              element={
                allowedViews.includes('internal') ? (
                  <RecordsPage
                    view="internal"
                    token={token}
                    onLogout={onLogout}
                    notify={notify}
                    serviceInfo={serviceInfo}
                    onStatusChange={setServiceStatus}
                  />
                ) : (
                  <Navigate to={`/records/${defaultView}`} replace />
                )
              }
            />
            <Route
              path="/records/external"
              element={
                allowedViews.includes('external') ? (
                  <RecordsPage
                    view="external"
                    token={token}
                    onLogout={onLogout}
                    notify={notify}
                    serviceInfo={serviceInfo}
                    onStatusChange={setServiceStatus}
                  />
                ) : (
                  <Navigate to={`/records/${defaultView}`} replace />
                )
              }
            />

            <Route path="/settings" element={<Navigate to="/settings/global" replace />} />
            <Route
              path="/settings/global"
              element={
                <>
                  <div className="mb-6">
                    <h2 className="text-2xl font-bold text-slate-900">{settingsHeader.global.title}</h2>
                    <p className="text-sm text-slate-500 mt-0.5">{settingsHeader.global.desc}</p>
                  </div>
                  <ServerSettings token={token} onLogout={onLogout} onNotify={notify} section="global" />
                </>
              }
            />
            <Route
              path="/settings/internal"
              element={
                isPrimary ? (
                  <>
                    <div className="mb-6">
                      <h2 className="text-2xl font-bold text-slate-900">{settingsHeader.internal.title}</h2>
                      <p className="text-sm text-slate-500 mt-0.5">{settingsHeader.internal.desc}</p>
                    </div>
                    <ServerSettings token={token} onLogout={onLogout} onNotify={notify} section="internal" />
                  </>
                ) : (
                  <Navigate to="/settings/global" replace />
                )
              }
            />
            <Route
              path="/settings/external"
              element={
                isPrimary ? (
                  <>
                    <div className="mb-6">
                      <h2 className="text-2xl font-bold text-slate-900">{settingsHeader.external.title}</h2>
                      <p className="text-sm text-slate-500 mt-0.5">{settingsHeader.external.desc}</p>
                    </div>
                    <ServerSettings token={token} onLogout={onLogout} onNotify={notify} section="external" />
                  </>
                ) : (
                  <Navigate to="/settings/global" replace />
                )
              }
            />

            <Route
              path="/filter"
              element={
                isExternalNode
                  ? <Navigate to={`/records/${defaultView}`} replace />
                  : <Navigate to="/filter/custom" replace />
              }
            />
            {(['custom', 'ads', 'whitelist']).map((sub) => (
              <Route
                key={sub}
                path={`/filter/${sub}`}
                element={
                  isExternalNode ? (
                    <Navigate to={`/records/${defaultView}`} replace />
                  ) : (
                    <>
                      <div className="mb-6">
                        <h2 className="text-2xl font-bold text-slate-900">{filterHeader[sub].title}</h2>
                        <p className="text-sm text-slate-500 mt-0.5">{filterHeader[sub].desc}</p>
                      </div>
                      <DomainFilter
                        token={token}
                        onLogout={onLogout}
                        onNotify={notify}
                        serviceInfo={serviceInfo}
                        subTab={sub}
                      />
                    </>
                  )
                }
              />
            ))}

            <Route
              path="/nodes"
              element={
                isPrimary ? (
                  <>
                    <div className="mb-6">
                      <h2 className="text-2xl font-bold text-slate-900">Cluster Nodes</h2>
                      <p className="text-sm text-slate-500 mt-0.5">
                        Manage secondary internal & external nodes with unique per-node TSIG keys and live SOA sync status
                      </p>
                    </div>
                    <ClusterNodes
                      token={token}
                      onLogout={onLogout}
                      onNotify={notify}
                      serviceInfo={serviceInfo}
                    />
                  </>
                ) : (
                  <Navigate to={`/records/${defaultView}`} replace />
                )
              }
            />

            <Route
              path="/configs"
              element={
                <>
                  <div className="mb-6">
                    <h2 className="text-2xl font-bold text-slate-900">Configuration Files</h2>
                    <p className="text-sm text-slate-500 mt-0.5">
                      Edit BIND9 configuration files with automatic syntax validation and rollback
                    </p>
                  </div>
                  <ConfigEditor
                    token={token}
                    onLogout={onLogout}
                    onNotify={notify}
                    serviceInfo={serviceInfo}
                  />
                </>
              }
            />

            <Route
              path="/service"
              element={
                <>
                  <div className="mb-6">
                    <h2 className="text-2xl font-bold text-slate-900">Service Control</h2>
                    <p className="text-sm text-slate-500 mt-0.5">
                      Inspect BIND9 status, run zone checks, and trigger rndc operations
                    </p>
                  </div>
                  <ServicePanel
                    token={token}
                    onLogout={onLogout}
                    onNotify={notify}
                    onStatusUpdate={setServiceStatus}
                    serviceInfo={serviceInfo}
                  />
                </>
              }
            />

            <Route path="*" element={<Navigate to={`/records/${defaultView}`} replace />} />
          </Routes>
        </div>
      </main>
    </div>
  );
};

export default Dashboard;
