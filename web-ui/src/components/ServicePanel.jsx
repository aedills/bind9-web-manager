import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { apiRequest } from '../utils/api';

const ServicePanel = ({ token, onLogout, onNotify, onStatusUpdate, serviceInfo }) => {
  const [statusData, setStatusData] = useState(null);
  const [loadingStatus, setLoadingStatus] = useState(false);
  const [runningAction, setRunningAction] = useState(null);
  const [lastResult, setLastResult] = useState(null);

  const fetchStatus = useCallback(async () => {
    setLoadingStatus(true);
    try {
      const data = await apiRequest('/api/service/status', {
        token,
        onUnauthorized: onLogout
      });
      setStatusData({ online: true, text: data.output || 'BIND9 is running' });
      if (onStatusUpdate) onStatusUpdate('online');
    } catch (err) {
      setStatusData({ online: false, text: err.message });
      if (onStatusUpdate) onStatusUpdate('offline');
    } finally {
      setLoadingStatus(false);
    }
  }, [token, onLogout, onStatusUpdate]);

  useEffect(() => {
    fetchStatus();
  }, [fetchStatus]);

  const runAction = async (key, label, path, body) => {
    setRunningAction(key);
    try {
      const data = await apiRequest(path, {
        method: 'POST',
        token,
        onUnauthorized: onLogout,
        body
      });
      setLastResult({
        label,
        success: true,
        output: data.output || 'Completed successfully (no output).'
      });
      onNotify('success', `${label} succeeded.`);
      if (key === 'reload' || key === 'reconfig' || key.startsWith('retransfer')) {
        fetchStatus();
      }
    } catch (err) {
      setLastResult({
        label,
        success: false,
        output: err.message
      });
      onNotify('error', `${label} failed.`);
    } finally {
      setRunningAction(null);
    }
  };

  const actions = useMemo(() => {
    const allowedViews = serviceInfo?.allowed_views || ['internal', 'external'];
    const isNode = Boolean(serviceInfo?.is_node ?? serviceInfo?.is_slave);
    const primaryView = allowedViews[0] || 'internal';

    const list = [
      {
        key: 'reload',
        label: 'Reload All Zones',
        desc: 'Run rndc reload to apply zone file updates',
        path: '/api/service/reload',
        body: {}
      },
      {
        key: 'reconfig',
        label: 'Reconfig BIND9',
        desc: 'Validate named.conf and reload configuration',
        path: '/api/service/reconfig',
        body: {}
      },
      {
        key: 'flush',
        label: 'Flush DNS Cache',
        desc: 'Clear resolver cache with rndc flush',
        path: '/api/service/flush',
        body: {}
      },
      {
        key: 'check-conf',
        label: 'Check Config Syntax',
        desc: 'Run named-checkconf on /etc/bind/named.conf',
        path: '/api/service/check-conf',
        body: {}
      }
    ];

    if (isNode) {
      list.push(
        {
          key: 'retransfer-fwd',
          label: 'Force Retransfer (Forward)',
          desc: 'Pull full forward zone transfer from primary via rndc retransfer',
          path: '/api/service/retransfer',
          body: { view: primaryView, reverse: false }
        },
        {
          key: 'retransfer-ptr',
          label: 'Force Retransfer (PTR)',
          desc: 'Pull full reverse PTR zone transfer from primary',
          path: '/api/service/retransfer',
          body: { view: primaryView, reverse: true }
        },
        {
          key: 'refresh-fwd',
          label: 'Refresh Forward Zone',
          desc: 'Schedule immediate SOA refresh check with primary',
          path: '/api/service/refresh',
          body: { view: primaryView, reverse: false }
        }
      );
    }

    if (allowedViews.includes('internal')) {
      list.push(
        {
          key: 'check-int',
          label: 'Check Internal Zone',
          desc: 'Validate forward internal zone with named-checkzone',
          path: '/api/service/check-zone',
          body: { view: 'internal', reverse: false }
        },
        {
          key: 'check-ptr-int',
          label: 'Check Internal PTR',
          desc: 'Validate internal reverse zone file',
          path: '/api/service/check-zone',
          body: { view: 'internal', reverse: true }
        }
      );
    }

    if (allowedViews.includes('external')) {
      list.push(
        {
          key: 'check-ext',
          label: 'Check External Zone',
          desc: 'Validate forward external zone with named-checkzone',
          path: '/api/service/check-zone',
          body: { view: 'external', reverse: false }
        },
        {
          key: 'check-ptr-ext',
          label: 'Check External PTR',
          desc: 'Validate external reverse zone file',
          path: '/api/service/check-zone',
          body: { view: 'external', reverse: true }
        }
      );
    }

    return list;
  }, [serviceInfo]);

  return (
    <div className="space-y-6">
      {serviceInfo && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Server Role</p>
            <p className="text-base font-bold text-slate-900 mt-1 font-mono">{serviceInfo.role}</p>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Primary Domain</p>
            <p className="text-base font-bold text-slate-900 mt-1 font-mono">{serviceInfo.domain}</p>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Active Views</p>
            <p className="text-base font-bold text-slate-900 mt-1 capitalize">
              {(serviceInfo.allowed_views || []).join(', ')}
            </p>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              {(serviceInfo.is_node ?? serviceInfo.is_slave) ? 'Primary Server IP' : 'Record Access'}
            </p>
            <p className="text-base font-bold text-slate-900 mt-1 font-mono">
              {(serviceInfo.is_node ?? serviceInfo.is_slave) ? (serviceInfo.primary_ip || serviceInfo.master_ip || 'Not set') : 'Read / Write'}
            </p>
          </div>
        </div>
      )}

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <h2 className="text-sm font-semibold text-slate-900">BIND9 Service Status</h2>
            {statusData && (
              <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                statusData.online
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-red-100 text-red-800'
              }`}>
                <span className={`w-1.5 h-1.5 rounded-full ${statusData.online ? 'bg-emerald-500' : 'bg-red-500'}`}></span>
                {statusData.online ? 'Online' : 'Unreachable'}
              </span>
            )}
          </div>
          <button
            onClick={fetchStatus}
            disabled={loadingStatus}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 disabled:opacity-50"
          >
            {loadingStatus ? 'Refreshing...' : 'Refresh Status'}
          </button>
        </div>
        <pre className="p-5 bg-slate-950 text-slate-200 font-mono text-xs leading-relaxed overflow-x-auto max-h-60">
          {loadingStatus && !statusData ? 'Querying rndc status...' : (statusData?.text || 'No status available')}
        </pre>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {actions.map((action) => (
          <button
            key={action.key}
            onClick={() => runAction(action.key, action.label, action.path, action.body)}
            disabled={runningAction !== null}
            className="text-left p-4 bg-white rounded-xl border border-slate-200 shadow-sm hover:border-indigo-300 hover:shadow transition-all disabled:opacity-50"
          >
            <p className="text-sm font-semibold text-slate-900">
              {runningAction === action.key ? 'Running...' : action.label}
            </p>
            <p className="text-xs text-slate-500 mt-1">{action.desc}</p>
          </button>
        ))}
      </div>

      {lastResult && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700 uppercase tracking-wider">
              Output: {lastResult.label}
            </span>
            <span className={`px-2 py-0.5 rounded text-xs font-semibold ${
              lastResult.success ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'
            }`}>
              {lastResult.success ? 'Success' : 'Failed'}
            </span>
          </div>
          <pre className="p-4 bg-slate-950 text-slate-200 font-mono text-xs leading-relaxed overflow-x-auto whitespace-pre-wrap">
            {lastResult.output}
          </pre>
        </div>
      )}
    </div>
  );
};

export default ServicePanel;
