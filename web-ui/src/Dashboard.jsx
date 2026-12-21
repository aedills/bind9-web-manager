import React, { useState, useEffect } from 'react';
import RecordTable from './components/RecordTable';
import RecordModal from './components/RecordModal';

const API_BASE = `${import.meta.env.VITE_API_URL || 'http://localhost:8084'}/api/record`;

const Dashboard = ({ token, onLogout }) => {
  const [view, setView] = useState('internal');
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [currentRecord, setCurrentRecord] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');

  const fetchRecords = async () => {
    setLoading(true);
    setError(null);
    try {
      const q = searchQuery ? `&q=${encodeURIComponent(searchQuery)}` : '';
      const response = await fetch(`${API_BASE}/list?view=${view}${q}`, {
        headers: { 
          'Authorization': `Bearer ${token}` 
        }
      });
      if (response.status === 401) {
        onLogout();
        return;
      }
      if (!response.ok) throw new Error('Failed to fetch records');
      const data = await response.json();
      setRecords(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRecords();
  }, [view, searchQuery]);

  const handleAdd = () => {
    setCurrentRecord(null);
    setIsModalOpen(true);
  };

  const handleEdit = (record) => {
    setCurrentRecord(record);
    setIsModalOpen(true);
  };

  const handleDelete = async (record) => {
    if (!window.confirm(`Are you sure you want to delete ${record.name}?`)) return;
    try {
      const response = await fetch(`${API_BASE}/delete`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          view,
          name: record.name,
          type: record.type,
          content: record.content
        })
      });
      if (response.status === 401) {
        onLogout();
        return;
      }
      if (!response.ok) throw new Error('Failed to delete');
      fetchRecords();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleSave = async (formData) => {
    try {
      let url = `${API_BASE}/add`;
      let body = { view, ...formData };
      let method = 'POST';

      if (currentRecord) {
        url = `${API_BASE}/update`;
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

      const response = await fetch(url, {
        method,
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify(body)
      });
      
      const resData = await response.json();

      if (response.status === 401) {
        onLogout();
        return;
      }

      if (!response.ok) throw new Error(resData.error || 'Operation failed');
      
      setIsModalOpen(false);
      fetchRecords();
    } catch (err) {
      alert(err.message);
    }
  };

  return (
    <div className="min-h-screen bg-gray-100 p-4">
      <div className="max-w-7xl mx-auto">
        <div className="mb-4 flex justify-between items-center">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Bind9 Manager</h1>
            <p className="text-gray-500 mt-1">
              Manage your{' '}
              <span className="relative group cursor-pointer" onClick={onLogout}>
                DNS
                <span className="absolute bottom-full left-1/2 transform -translate-x-1/2 mb-2 px-2 py-1 bg-gray-800 text-white text-xs rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none shadow-lg z-10">
                  DO NOT CLICK!
                  <span className="absolute top-full left-1/2 transform -translate-x-1/2 -mt-1 border-4 border-transparent border-t-gray-800"></span>
                </span>
              </span>{' '}
              records easily
            </p>
          </div>
          <div className="flex gap-4">
             <div className="bg-white rounded-lg shadow p-1 flex">
                <button
                  onClick={() => setView('internal')}
                  className={`px-4 py-2 rounded-md transition-colors ${view === 'internal' ? 'bg-indigo-100 text-indigo-700 font-medium' : 'text-gray-600 hover:bg-gray-50'}`}
                >
                  Internal
                </button>
                <button
                  onClick={() => setView('external')}
                  className={`px-4 py-2 rounded-md transition-colors ${view === 'external' ? 'bg-indigo-100 text-indigo-700 font-medium' : 'text-gray-600 hover:bg-gray-50'}`}
                >
                  External
                </button>
             </div>
             <button
                onClick={handleAdd}
                className="bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-lg shadow transition-colors flex items-center gap-2"
              >
                <span>+ Add Record</span>
              </button>
          </div>
        </div>

        {error && (
          <div className="bg-red-50 border-l-4 border-red-500 p-4 mb-6">
            <div className="flex">
              <div className="ml-3">
                <p className="text-sm text-red-700">{error}</p>
              </div>
            </div>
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
        />
      </div>
    </div>
  );
};

export default Dashboard;
