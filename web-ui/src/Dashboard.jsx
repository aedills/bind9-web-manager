import React, { useState, useEffect, useCallback } from 'react';
import RecordTable from './components/RecordTable';
import RecordModal from './components/RecordModal';
import ConfigEditor from './components/ConfigEditor';
import ServicePanel from './components/ServicePanel';
import { apiRequest } from './utils/api';

const NAV_ITEMS = [
  { id: 'records', label: 'DNS Records' },
  { id: 'configs', label: 'Config Files' },
  { id: 'service', label: 'Service Control' }
];

const Dashboard = ({ token, onLogout }) => {
  const [activeTab, setActiveTab] = useState('records');
  const [view, setView] = useState('internal');
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [currentRecord, setCurrentRecord] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [serviceStatus, setServiceStatus] = useState('checking');
  const [toast, setToast] = useState(null);

  const notify = useCallback((type, message) => {
    setToast({ type, message });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(searchQuery), 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const checkServiceHealth = useCallback(async () => {
    try {
      await apiRequest('/api/service/status', { token, onUnauthorized: onLogout });
      setServiceStatus('online');
    } catch {
      setServiceStatus('offline');
    }
  }, [token, onLogout]);

  useEffect(() => {
    checkServiceHealth();
  }, [checkServiceHealth]);

  const fetchRecords = useCallback(async () => {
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
  }, [view, debouncedQuery, token, onLogout]);

  useEffect(() => {
    if (activeTab === 'records') {
      fetchRecords();
    }
  }, [activeTab, fetchRecords]);

  const handleAdd = () => {
    setCurrentRecord(null);
    setIsModalOpen(true);
  };

  const handleEdit = (record) => {
    setCurrentRecord(record);
    setIsModalOpen(true);
  };

  const handleDelete = async (record) => {
    if (!window.confirm(`Delete ${record.type} record "${record.name}" (${record.content})?`)) return;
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
      setServiceStatus('online');
    } catch (err) {
      notify('error', err.message);
    }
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

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col md:flex-row">
      <aside className="w-full md:w-64 bg-slate-900 text-slate-200 flex flex-col shrink-0">
        <div className="p-5 border-b border-slate-800 flex items-center justify-between md:block">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center shrink-0">
              <svg className="w-5 h-5 text-indigo-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 12h14M5 12a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v4a2 2 0 01-2 2M5 12a2 2 0 00-2 2v4a2 2 0 002 2h14a2 2 0 002-2v-4a2 2 0 00-2-2m-2-4h.01M17 16h.01" />
              </svg>
            </div>
            <div>
              <h1 className="text-base font-bold text-white leading-tight">Bind9 Manager</h1>
              <div className="flex items-center gap-1.5 mt-0.5">
                <span className={`w-2 h-2 rounded-full ${statusDot}`}></span>
                <span className="text-xs text-slate-400">{statusLabel}</span>
              </div>
            </div>
          </div>
          <button
            onClick={onLogout}
            className="md:hidden px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-800 text-slate-300 hover:bg-slate-700"
          >
            Sign Out
          </button>
        </div>

        <nav className="p-3 flex md:flex-col gap-1 overflow-x-auto flex-1">
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`px-3.5 py-2.5 rounded-lg text-sm font-medium text-left whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="hidden md:block p-4 border-t border-slate-800">
          <button
            onClick={onLogout}
            className="w-full px-3.5 py-2 rounded-lg text-sm font-medium text-slate-300 hover:text-white bg-slate-800/80 hover:bg-slate-800 transition-colors flex items-center justify-center gap-2"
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
          {toast && (
            <div className={`mb-5 px-4 py-3 rounded-xl border text-sm font-medium flex items-center justify-between shadow-sm ${
              toast.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : toast.type === 'warning'
                ? 'bg-amber-50 border-amber-200 text-amber-800'
                : 'bg-red-50 border-red-200 text-red-800'
            }`}>
              <span>{toast.message}</span>
              <button onClick={() => setToast(null)} className="ml-4 opacity-70 hover:opacity-100">
                ✕
              </button>
            </div>
          )}

          {activeTab === 'records' && (
            <>
              <div className="mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                  <h2 className="text-2xl font-bold text-slate-900">DNS Records</h2>
                  <p className="text-sm text-slate-500 mt-0.5">
                    Manage split-horizon zone records and automatic PTR entries
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="bg-white rounded-lg border border-slate-200 p-1 flex shadow-sm">
                    <button
                      onClick={() => setView('internal')}
                      className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                        view === 'internal'
                          ? 'bg-indigo-600 text-white shadow-sm'
                          : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      Internal
                    </button>
                    <button
                      onClick={() => setView('external')}
                      className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                        view === 'external'
                          ? 'bg-indigo-600 text-white shadow-sm'
                          : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      External
                    </button>
                  </div>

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
                </div>
              </div>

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
              />

              <RecordModal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                record={currentRecord}
                onSave={handleSave}
                view={view}
                saving={saving}
              />
            </>
          )}

          {activeTab === 'configs' && (
            <>
              <div className="mb-6">
                <h2 className="text-2xl font-bold text-slate-900">Configuration Files</h2>
                <p className="text-sm text-slate-500 mt-0.5">
                  Edit BIND9 configuration files with automatic syntax validation and rollback
                </p>
              </div>
              <ConfigEditor token={token} onLogout={onLogout} onNotify={notify} />
            </>
          )}

          {activeTab === 'service' && (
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
              />
            </>
          )}
        </div>
      </main>
    </div>
  );
};

export default Dashboard;
