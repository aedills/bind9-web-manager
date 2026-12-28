import React, { useState, useEffect, useMemo } from 'react';

const RecordModal = ({ isOpen, onClose, record, onSave, view, saving, domain }) => {
  const cleanDomain = (domain || 'contoh.com').replace(/\.+$/, '');
  const domainOrigin = `${cleanDomain}.`;

  const [overwriteName, setOverwriteName] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    type: 'A',
    content: '',
    ttl: 300
  });

  const contentHints = useMemo(() => ({
    A: { placeholder: '10.0.12.20', hint: 'IPv4 address (PTR record will be synced automatically)' },
    AAAA: { placeholder: '2001:db8::1', hint: 'IPv6 address' },
    CNAME: { placeholder: `target.${domainOrigin}`, hint: 'Canonical target hostname (end with a dot for FQDN)' },
    MX: { placeholder: `10 mail.${domainOrigin}`, hint: 'Priority followed by mail server hostname' },
    NS: { placeholder: `ns1.${domainOrigin}`, hint: 'Authoritative nameserver hostname' },
    TXT: { placeholder: '"v=spf1 ~all"', hint: 'Text value (wrap in quotes if it contains spaces)' },
    SRV: { placeholder: `10 5 443 target.${domainOrigin}`, hint: 'Priority Weight Port Target' }
  }), [domainOrigin]);

  useEffect(() => {
    if (!isOpen) return;

    if (record) {
      const rawName = (record.name || '').trim();
      const suffix = `.${domainOrigin}`;
      if (rawName === '@' || rawName === domainOrigin || rawName === cleanDomain) {
        setOverwriteName(false);
        setFormData({
          name: '@',
          type: record.type,
          content: record.content,
          ttl: record.ttl || 300
        });
      } else if (rawName.endsWith(suffix)) {
        setOverwriteName(false);
        setFormData({
          name: rawName.slice(0, -suffix.length),
          type: record.type,
          content: record.content,
          ttl: record.ttl || 300
        });
      } else {
        setOverwriteName(true);
        setFormData({
          name: rawName,
          type: record.type,
          content: record.content,
          ttl: record.ttl || 300
        });
      }
    } else {
      setOverwriteName(false);
      setFormData({
        name: '',
        type: 'A',
        content: '',
        ttl: 300
      });
    }
  }, [record, isOpen, cleanDomain, domainOrigin]);

  if (!isOpen) return null;

  const computeFqdn = (raw, isOverwrite) => {
    const trimmed = (raw || '').trim();
    if (isOverwrite) {
      return trimmed || '—';
    }
    if (!trimmed || trimmed === '@') {
      return domainOrigin;
    }
    return `${trimmed.replace(/\.+$/, '')}.${domainOrigin}`;
  };

  const handleToggleOverwrite = (checked) => {
    setOverwriteName(checked);
    setFormData((prev) => {
      const trimmed = (prev.name || '').trim();
      if (checked) {
        if (!trimmed || trimmed === '@') {
          return { ...prev, name: domainOrigin };
        }
        return { ...prev, name: `${trimmed.replace(/\.+$/, '')}.${domainOrigin}` };
      }
      const suffix = `.${domainOrigin}`;
      if (trimmed === domainOrigin || trimmed === cleanDomain) {
        return { ...prev, name: '@' };
      }
      if (trimmed.endsWith(suffix)) {
        return { ...prev, name: trimmed.slice(0, -suffix.length) };
      }
      return prev;
    });
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value
    }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const trimmed = (formData.name || '').trim();
    let finalName = trimmed;
    if (!overwriteName) {
      finalName = !trimmed || trimmed === '@' ? '@' : trimmed.replace(/\.+$/, '');
    }

    onSave({
      ...formData,
      name: finalName,
      ttl: parseInt(formData.ttl, 10) || 300
    });
  };

  const typeMeta = contentHints[formData.type] || { placeholder: 'Record value', hint: '' };
  const previewFqdn = computeFqdn(formData.name, overwriteName);

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm overflow-y-auto h-full w-full flex items-center justify-center z-50 p-4">
      <div className="relative w-full max-w-lg bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              {record ? 'Edit DNS Record' : 'Add DNS Record'}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Target view: <span className="font-semibold uppercase text-indigo-600">{view}</span>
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

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">Type</label>
              <select
                name="type"
                value={formData.type}
                onChange={handleChange}
                className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none disabled:bg-slate-100 disabled:text-slate-500"
                disabled={!!record}
              >
                {['A', 'AAAA', 'CNAME', 'MX', 'NS', 'TXT', 'SRV'].map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">TTL (sec)</label>
              <input
                type="number"
                name="ttl"
                min="60"
                value={formData.ttl}
                onChange={handleChange}
                className="block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
                required
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider">
                {overwriteName ? 'Full Record Name (FQDN)' : 'Subdomain / Host'}
              </label>
              <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={overwriteName}
                  onChange={(e) => handleToggleOverwrite(e.target.checked)}
                  className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <span>Overwrite full domain</span>
              </label>
            </div>

            {overwriteName ? (
              <input
                type="text"
                name="name"
                value={formData.name}
                onChange={handleChange}
                placeholder={`sub.${domainOrigin}`}
                className="block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
                required
              />
            ) : (
              <div className="flex rounded-lg shadow-sm">
                <input
                  type="text"
                  name="name"
                  value={formData.name}
                  onChange={handleChange}
                  placeholder="app or @"
                  className="block w-full min-w-0 flex-1 rounded-l-lg border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
                  required
                />
                <span className="inline-flex items-center px-3 rounded-r-lg border border-l-0 border-slate-300 bg-slate-100 text-slate-600 text-xs font-mono select-none">
                  .{cleanDomain}
                </span>
              </div>
            )}

            <div className="mt-1.5 flex items-center justify-between gap-2 text-xs">
              <span className="text-slate-500 truncate">
                FQDN: <code className="font-mono font-semibold text-slate-700">{previewFqdn}</code>
              </span>
              {!overwriteName && (
                <button
                  type="button"
                  onClick={() => setFormData((prev) => ({ ...prev, name: '@' }))}
                  className="shrink-0 text-indigo-600 hover:text-indigo-800 font-medium"
                >
                  Use @ (root)
                </button>
              )}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">Content</label>
            <input
              type="text"
              name="content"
              value={formData.content}
              onChange={handleChange}
              placeholder={typeMeta.placeholder}
              className="block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
              required
            />
            {typeMeta.hint && (
              <p className="text-xs text-slate-500 mt-1.5">{typeMeta.hint}</p>
            )}
          </div>

          <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-lg text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 transition-colors shadow-sm"
            >
              {saving ? 'Saving...' : 'Save Record'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default RecordModal;
