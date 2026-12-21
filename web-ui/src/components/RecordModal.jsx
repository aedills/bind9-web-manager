import React, { useState, useEffect } from 'react';

const CONTENT_HINTS = {
  A: { placeholder: '10.0.12.20', hint: 'IPv4 address (PTR record will be synced automatically)' },
  AAAA: { placeholder: '2001:db8::1', hint: 'IPv6 address' },
  CNAME: { placeholder: 'target.contoh.com.', hint: 'Canonical target hostname (end with a dot for FQDN)' },
  MX: { placeholder: '10 mail.contoh.com.', hint: 'Priority followed by mail server hostname' },
  NS: { placeholder: 'ns1.contoh.com.', hint: 'Authoritative nameserver hostname' },
  TXT: { placeholder: '"v=spf1 ~all"', hint: 'Text value (wrap in quotes if it contains spaces)' },
  SRV: { placeholder: '10 5 443 target.contoh.com.', hint: 'Priority Weight Port Target' }
};

const RecordModal = ({ isOpen, onClose, record, onSave, view, saving }) => {
  const [formData, setFormData] = useState({
    name: '',
    type: 'A',
    content: '',
    ttl: 300
  });

  useEffect(() => {
    if (record) {
      setFormData({
        name: record.name,
        type: record.type,
        content: record.content,
        ttl: record.ttl || 300
      });
    } else {
      setFormData({
        name: '',
        type: 'A',
        content: '',
        ttl: 300
      });
    }
  }, [record, isOpen]);

  if (!isOpen) return null;

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value
    }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    onSave({
      ...formData,
      ttl: parseInt(formData.ttl, 10) || 300
    });
  };

  const typeMeta = CONTENT_HINTS[formData.type] || { placeholder: 'Record value', hint: '' };

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm overflow-y-auto h-full w-full flex items-center justify-center z-50 p-4">
      <div className="relative w-full max-w-md bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden">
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
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">Name</label>
            <input
              type="text"
              name="name"
              value={formData.name}
              onChange={handleChange}
              placeholder="@ or subdomain (e.g. app)"
              className="block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
              required
            />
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
