import React, { useState, useMemo, useEffect } from 'react';

const TYPE_STYLES = {
  A: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  AAAA: 'bg-teal-50 text-teal-700 ring-teal-600/20',
  CNAME: 'bg-sky-50 text-sky-700 ring-sky-600/20',
  MX: 'bg-amber-50 text-amber-700 ring-amber-600/20',
  NS: 'bg-purple-50 text-purple-700 ring-purple-600/20',
  TXT: 'bg-slate-100 text-slate-700 ring-slate-600/20',
  SRV: 'bg-rose-50 text-rose-700 ring-rose-600/20',
  SOA: 'bg-gray-100 text-gray-600 ring-gray-500/20'
};

const FILTER_TYPES = ['ALL', 'A', 'AAAA', 'CNAME', 'MX', 'NS', 'TXT', 'SRV', 'SOA'];
const PAGE_SIZE = 15;

const RecordTable = ({
  records,
  onEdit,
  onDelete,
  searchQuery,
  onSearchChange,
  loading,
  readOnly = false
}) => {
  const [selectedType, setSelectedType] = useState('ALL');
  const [page, setPage] = useState(1);

  const filteredRecords = useMemo(() => {
    if (selectedType === 'ALL') return records;
    return records.filter((r) => r.type === selectedType);
  }, [records, selectedType]);

  useEffect(() => {
    setPage(1);
  }, [selectedType, searchQuery, records.length]);

  const totalPages = Math.max(1, Math.ceil(filteredRecords.length / PAGE_SIZE));
  const paginatedRecords = filteredRecords.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const colCount = readOnly ? 4 : 5;

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
      <div className="p-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 bg-slate-50/70">
        <div className="flex flex-wrap items-center gap-1.5">
          {FILTER_TYPES.map((type) => (
            <button
              key={type}
              onClick={() => setSelectedType(type)}
              className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors ${
                selectedType === type
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
              }`}
            >
              {type}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3">
          <span className="text-xs font-medium text-slate-500 whitespace-nowrap">
            {filteredRecords.length} record{filteredRecords.length === 1 ? '' : 's'}
          </span>
          <div className="relative w-full sm:w-64">
            <svg className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35M17 11A6 6 0 115 11a6 6 0 0112 0z" />
            </svg>
            <input
              type="text"
              placeholder="Search name, type, or value..."
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 text-sm rounded-lg border border-slate-300 bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
            />
          </div>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-slate-200">
          <thead className="bg-slate-50">
            <tr>
              <th className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider w-24">Type</th>
              <th className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">Name</th>
              <th className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">Content</th>
              <th className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider w-24">TTL</th>
              {!readOnly && (
                <th className="px-4 py-3 text-right text-xs font-semibold text-slate-500 uppercase tracking-wider w-36">Actions</th>
              )}
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={colCount} className="px-4 py-12 text-center">
                  <div className="inline-block animate-spin rounded-full h-7 w-7 border-2 border-slate-200 border-t-indigo-600"></div>
                  <p className="mt-2 text-slate-500 text-sm">Loading records...</p>
                </td>
              </tr>
            ) : paginatedRecords.length === 0 ? (
              <tr>
                <td colSpan={colCount} className="px-4 py-12 text-center text-slate-500 text-sm">
                  No DNS records match the current filter.
                </td>
              </tr>
            ) : (
              paginatedRecords.map((record, idx) => (
                <tr key={record.id || idx} className="hover:bg-slate-50/80 transition-colors">
                  <td className="px-4 py-3 whitespace-nowrap">
                    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-semibold ring-1 ring-inset ${TYPE_STYLES[record.type] || 'bg-slate-100 text-slate-700 ring-slate-500/20'}`}>
                      {record.type}
                    </span>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-sm font-medium text-slate-800 font-mono">
                    {record.name}
                  </td>
                  <td className="px-4 py-3 text-sm text-slate-600 font-mono max-w-md truncate" title={record.content}>
                    {record.content}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-sm text-slate-500 font-mono">
                    {record.ttl}
                  </td>
                  {!readOnly && (
                    <td className="px-4 py-3 whitespace-nowrap text-right text-sm font-medium">
                      {record.type === 'SOA' ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-slate-100 text-slate-500">
                          Protected
                        </span>
                      ) : (
                        <div className="inline-flex items-center gap-2">
                          <button
                            onClick={() => onEdit(record)}
                            className="px-2.5 py-1 rounded-md text-xs font-medium text-indigo-700 bg-indigo-50 hover:bg-indigo-100 transition-colors"
                          >
                            Edit
                          </button>
                          <button
                            onClick={() => onDelete(record)}
                            className="px-2.5 py-1 rounded-md text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 transition-colors"
                          >
                            Delete
                          </button>
                        </div>
                      )}
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="px-4 py-3 border-t border-slate-200 bg-slate-50/70 flex items-center justify-between text-xs text-slate-600">
          <span>
            Page {page} of {totalPages}
          </span>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page === 1}
              className="px-3 py-1 rounded-md border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40"
            >
              Previous
            </button>
            <button
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page === totalPages}
              className="px-3 py-1 rounded-md border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default RecordTable;
