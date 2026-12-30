import React, { useState, useEffect, useCallback } from 'react';
import { apiRequest } from '../utils/api';
import { confirmAction } from '../utils/swal';

const ROLE_META = {
  'node-internal': { label: 'Internal Node', style: 'bg-sky-50 text-sky-700 ring-sky-600/20' },
  'node-external': { label: 'External Node', style: 'bg-amber-50 text-amber-700 ring-amber-600/20' }
};

const SYNC_BADGE = {
  in_sync: { label: 'In Sync', dot: 'bg-emerald-500', style: 'bg-emerald-50 text-emerald-800 ring-emerald-600/20' },
  out_of_sync: { label: 'Out of Sync', dot: 'bg-amber-500', style: 'bg-amber-50 text-amber-800 ring-amber-600/20' },
  offline: { label: 'Offline', dot: 'bg-red-500', style: 'bg-red-50 text-red-800 ring-red-600/20' }
};

const EnvSnippetModal = ({ modalData, onClose, onCopy }) => {
  if (!modalData) return null;
  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm overflow-y-auto h-full w-full flex items-center justify-center z-50 p-4">
      <div className="relative w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-slate-900">{modalData.title}</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Save this as <code className="font-mono">.env</code> on <span className="font-mono font-semibold text-slate-700">{modalData.node?.name}</span> ({modalData.node?.ip})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-200/60"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="p-5 bg-slate-950">
          <pre className="text-slate-100 font-mono text-xs leading-relaxed overflow-x-auto whitespace-pre">
            {modalData.snippet}
          </pre>
        </div>

        <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
          <span className="text-xs text-slate-500">
            Contains a unique 256-bit TSIG key (<code className="font-mono">{modalData.node?.tsig_key_name}</code>)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onCopy(modalData.snippet)}
              className="px-4 py-2 rounded-lg text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 shadow-sm transition-colors"
            >
              Copy .env
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-xs font-medium text-slate-700 bg-slate-200 hover:bg-slate-300 transition-colors"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

const ClusterNodes = ({ token, onLogout, onNotify, serviceInfo }) => {
  const [health, setHealth] = useState(null);
  const [loading, setLoading] = useState(false);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [role, setRole] = useState('node-internal');
  const [ip, setIp] = useState('');
  const [envModal, setEnvModal] = useState(null);

  const fetchHealth = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiRequest('/api/nodes/health', {
        token,
        onUnauthorized: onLogout
      });
      setHealth(data);
    } catch (err) {
      onNotify('error', err.message);
    } finally {
      setLoading(false);
    }
  }, [token, onLogout, onNotify]);

  useEffect(() => {
    fetchHealth();
  }, [fetchHealth]);

  const handleCopy = async (text) => {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = text;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.focus();
        textarea.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(textarea);
        if (!ok) {
          throw new Error('Copy command failed');
        }
      }
      onNotify('success', 'Copied .env snippet to clipboard.');
    } catch {
      onNotify('error', 'Failed to copy to clipboard.');
    }
  };

  const handleAddNode = async (e) => {
    e.preventDefault();
    if (!name.trim() || !ip.trim()) return;
    setAdding(true);
    try {
      const res = await apiRequest('/api/nodes', {
        method: 'POST',
        token,
        onUnauthorized: onLogout,
        body: { name: name.trim(), role, ip: ip.trim() }
      });
      setName('');
      setIp('');
      onNotify('success', `Node "${res.node.name}" registered with unique TSIG key.`);
      setEnvModal({
        title: 'Node Registered — Deployment .env',
        node: res.node,
        snippet: res.env_snippet
      });
      fetchHealth();
    } catch (err) {
      onNotify('error', err.message);
    } finally {
      setAdding(false);
    }
  };

  const handleShowEnv = async (node) => {
    try {
      const res = await apiRequest(`/api/nodes/${encodeURIComponent(node.id)}/env`, {
        token,
        onUnauthorized: onLogout
      });
      setEnvModal({
        title: 'Node Deployment .env',
        node: res.node,
        snippet: res.env_snippet
      });
    } catch (err) {
      onNotify('error', err.message);
    }
  };

  const handleRotateKey = async (node) => {
    const ok = await confirmAction({
      title: 'Rotate TSIG Key?',
      text: `Generate a new unique TSIG key for "${node.name}" (${node.ip})? The previous key will be revoked immediately.`,
      confirmText: 'Rotate Key',
      danger: false
    });
    if (!ok) return;
    try {
      const res = await apiRequest(`/api/nodes/${encodeURIComponent(node.id)}/rotate-key`, {
        method: 'POST',
        token,
        onUnauthorized: onLogout
      });
      onNotify('success', `TSIG key rotated for ${node.name}.`);
      setEnvModal({
        title: 'New TSIG Key — Updated .env',
        node: res.node,
        snippet: res.env_snippet
      });
      fetchHealth();
    } catch (err) {
      onNotify('error', err.message);
    }
  };

  const handleDeleteNode = async (node) => {
    const ok = await confirmAction({
      title: 'Remove Secondary Node?',
      text: `Remove "${node.name}" (${node.ip}) and revoke its TSIG key from this primary server?`,
      confirmText: 'Yes, Remove',
      danger: true
    });
    if (!ok) return;
    try {
      await apiRequest(`/api/nodes/${encodeURIComponent(node.id)}`, {
        method: 'DELETE',
        token,
        onUnauthorized: onLogout
      });
      onNotify('success', `Removed node ${node.name} and revoked its TSIG key.`);
      fetchHealth();
    } catch (err) {
      onNotify('error', err.message);
    }
  };

  const nodes = health?.nodes || [];
  const internalCount = nodes.filter((n) => n.role === 'node-internal').length;
  const externalCount = nodes.filter((n) => n.role === 'node-external').length;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Registered Nodes</p>
          <p className="text-2xl font-bold text-slate-900 mt-1 font-mono">{nodes.length}</p>
          <p className="text-xs text-slate-500 mt-0.5">{internalCount} internal · {externalCount} external</p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Primary Internal SOA</p>
          <p className="text-lg font-bold text-slate-900 mt-1.5 font-mono">
            {health?.primary_serials?.internal || '—'}
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Primary External SOA</p>
          <p className="text-lg font-bold text-slate-900 mt-1.5 font-mono">
            {health?.primary_serials?.external || '—'}
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Auto-Registration</p>
          <div className="mt-2">
            {serviceInfo?.cluster_enabled ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold bg-emerald-50 text-emerald-700 ring-1 ring-emerald-600/20">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                Enabled (CLUSTER_TOKEN)
              </span>
            ) : (
              <span className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-semibold bg-slate-100 text-slate-600 ring-1 ring-slate-500/20">
                Manual Only
              </span>
            )}
          </div>
        </div>
      </div>

      <form onSubmit={handleAddNode} className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 bg-slate-50">
          <h3 className="text-sm font-semibold text-slate-900">Register New Secondary Node</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Automatically generates a unique 256-bit TSIG key, updates <code className="font-mono">named.conf.view</code>, and reloads BIND9
          </p>
        </div>
        <div className="p-5 grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
          <div className="md:col-span-4">
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
              Node Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. ns2-internal"
              className="block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
              required
            />
          </div>

          <div className="md:col-span-3">
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
              Node Type
            </label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value)}
              className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
            >
              <option value="node-internal">Internal Node</option>
              <option value="node-external">External Node</option>
            </select>
          </div>

          <div className="md:col-span-3">
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
              IP Address
            </label>
            <input
              type="text"
              value={ip}
              onChange={(e) => setIp(e.target.value)}
              placeholder="e.g. 10.0.14.86"
              className="block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
              required
            />
          </div>

          <div className="md:col-span-2">
            <button
              type="submit"
              disabled={adding}
              className="w-full px-4 py-2 rounded-lg text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 shadow-sm transition-colors"
            >
              {adding ? 'Adding...' : '+ Add Node'}
            </button>
          </div>
        </div>
      </form>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
          <span className="text-xs font-semibold text-slate-600 uppercase tracking-wider">
            Cluster Nodes & Live SOA Sync
          </span>
          <button
            type="button"
            onClick={fetchHealth}
            disabled={loading}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 disabled:opacity-50"
          >
            {loading ? 'Checking...' : 'Refresh Health'}
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200">
            <thead className="bg-slate-50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">Node</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">Type</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">TSIG Key</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">Sync Status</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">SOA Serial</th>
                <th className="px-4 py-3 text-right text-xs font-semibold text-slate-500 uppercase tracking-wider">Actions</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-slate-100">
              {loading && nodes.length === 0 ? (
                <tr>
                  <td colSpan="6" className="px-4 py-10 text-center text-sm text-slate-500">
                    Checking cluster node health...
                  </td>
                </tr>
              ) : nodes.length === 0 ? (
                <tr>
                  <td colSpan="6" className="px-4 py-10 text-center text-sm text-slate-500">
                    No secondary nodes registered yet. Add one above or connect a node using CLUSTER_TOKEN.
                  </td>
                </tr>
              ) : (
                nodes.map((node) => {
                  const roleMeta = ROLE_META[node.role] || ROLE_META['node-internal'];
                  const syncMeta = SYNC_BADGE[node.status] || SYNC_BADGE.offline;
                  return (
                    <tr key={node.id} className="hover:bg-slate-50/80">
                      <td className="px-4 py-3 whitespace-nowrap">
                        <p className="text-sm font-semibold text-slate-900 font-mono">{node.name}</p>
                        <p className="text-xs text-slate-500 font-mono">{node.ip}</p>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-semibold ring-1 ring-inset ${roleMeta.style}`}>
                          {roleMeta.label}
                        </span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-xs font-mono text-slate-600">
                        {node.tsig_key_name}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap" title={node.error || ''}>
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold ring-1 ring-inset ${syncMeta.style}`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${syncMeta.dot}`}></span>
                          {syncMeta.label}
                        </span>
                        {node.latency_ms !== null && node.latency_ms !== undefined && (
                          <span className="ml-2 text-xs text-slate-400 font-mono">{node.latency_ms} ms</span>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-xs font-mono text-slate-700">
                        {node.node_serial || '—'}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleShowEnv(node)}
                            className="px-2.5 py-1 rounded-md text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors"
                          >
                            .env
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRotateKey(node)}
                            className="px-2.5 py-1 rounded-md text-xs font-medium text-indigo-700 bg-indigo-50 hover:bg-indigo-100 transition-colors"
                          >
                            Rotate Key
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteNode(node)}
                            className="px-2.5 py-1 rounded-md text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 transition-colors"
                          >
                            Remove
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <EnvSnippetModal
        modalData={envModal}
        onClose={() => setEnvModal(null)}
        onCopy={handleCopy}
      />
    </div>
  );
};

export default ClusterNodes;
