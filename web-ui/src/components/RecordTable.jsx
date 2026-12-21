import React, { useState } from 'react';

const RecordTable = ({ records, onEdit, onDelete, searchQuery, onSearchChange, loading }) => {
  return (
    <div className="bg-white shadow rounded-lg overflow-hidden">
      <div className="p-3 border-b border-gray-200 flex justify-between items-center bg-gray-50">
        <h2 className="text-lg font-semibold text-gray-700">Records</h2>
        <input
          type="text"
          placeholder="Search records..."
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          className="rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm border p-2 w-64"
        />
      </div>
      <table className="min-w-full divide-y divide-gray-200">
        <thead className="bg-gray-50">
          <tr>
            <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Type</th>
            <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Name</th>
            <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Content</th>
            <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">TTL</th>
            <th className="px-4 py-2 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
          </tr>
        </thead>
        <tbody className="bg-white divide-y divide-gray-200">
          {loading ? (
             <tr>
                <td colSpan="5" className="px-4 py-8 text-center">
                   <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600"></div>
                   <p className="mt-2 text-gray-500 text-sm">Searching...</p>
                </td>
             </tr>
          ) : records.length === 0 ? (
             <tr>
                <td colSpan="5" className="px-4 py-2 text-center text-gray-500">No records found</td>
             </tr>
          ) : (
            records.map((record, idx) => (
              <tr key={record.id || idx} className="hover:bg-gray-50 transition-colors">
                <td className="px-4 py-2 whitespace-nowrap text-sm font-medium text-gray-900">{record.type}</td>
                <td className="px-4 py-2 whitespace-nowrap text-sm text-gray-500">{record.name}</td>
                <td className="px-4 py-2 text-sm text-gray-500 font-mono max-w-xs truncate" title={record.content}>{record.content}</td>
                <td className="px-4 py-2 whitespace-nowrap text-sm text-gray-500">{record.ttl}</td>
                <td className="px-4 py-2 whitespace-nowrap text-right text-sm font-medium">
                  {record.type === 'SOA' ? (
                    <span className="text-xs text-gray-400 italic">Protected</span>
                  ) : (
                    <>
                      <button
                        onClick={() => onEdit(record)}
                        className="text-indigo-600 hover:text-indigo-900 mr-4"
                      >
                        Edit
                      </button>
                      <button
                        onClick={() => onDelete(record)}
                        className="text-red-600 hover:text-red-900"
                      >
                        Delete
                      </button>
                    </>
                  )}
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
};

export default RecordTable;
