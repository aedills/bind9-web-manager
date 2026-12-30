import React, { useState, useEffect, useCallback } from 'react';
import { apiRequest } from '../utils/api';
import { confirmAction } from '../utils/swal';

const ConfigEditor = ({ token, onLogout, onNotify, serviceInfo }) => {
  const [files, setFiles] = useState([]);
  const [selectedFile, setSelectedFile] = useState(null);
  const [fileMeta, setFileMeta] = useState(null);
  const [content, setContent] = useState('');
  const [originalContent, setOriginalContent] = useState('');
  const [loadingList, setLoadingList] = useState(false);
  const [loadingFile, setLoadingFile] = useState(false);
  const [saving, setSaving] = useState(false);
  const [validating, setValidating] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [autoReconfig, setAutoReconfig] = useState(true);
  const [validationError, setValidationError] = useState(null);

  const fetchFiles = useCallback(async () => {
    setLoadingList(true);
    try {
      const data = await apiRequest('/api/config/files', {
        token,
        onUnauthorized: onLogout
      });
      setFiles(data);
      setSelectedFile((prev) => prev || (data[0] ? data[0].name : null));
    } catch (err) {
      onNotify('error', err.message);
    } finally {
      setLoadingList(false);
    }
  }, [token, onLogout, onNotify]);

  const fetchFileContent = useCallback(async (filename) => {
    if (!filename) return;
    setLoadingFile(true);
    setValidationError(null);
    try {
      const data = await apiRequest(`/api/config/file/${encodeURIComponent(filename)}`, {
        token,
        onUnauthorized: onLogout
      });
      setFileMeta(data);
      setContent(data.content || '');
      setOriginalContent(data.content || '');
    } catch (err) {
      onNotify('error', err.message);
    } finally {
      setLoadingFile(false);
    }
  }, [token, onLogout, onNotify]);

  useEffect(() => {
    fetchFiles();
  }, [fetchFiles]);

  useEffect(() => {
    if (selectedFile) {
      fetchFileContent(selectedFile);
    }
  }, [selectedFile, fetchFileContent]);

  const isDirty = content !== originalContent;

  const handleSelectFile = async (filename) => {
    if (filename === selectedFile) return;
    if (isDirty) {
      const confirmed = await confirmAction({
        title: 'Discard Unsaved Changes?',
        text: `You have unsaved edits in ${selectedFile}. Switch files anyway?`,
        confirmText: 'Discard',
        danger: true
      });
      if (!confirmed) return;
    }
    setSelectedFile(filename);
  };

  const handleSave = async () => {
    if (!selectedFile || !fileMeta?.editable) return;
    setSaving(true);
    setValidationError(null);
    try {
      const res = await apiRequest(`/api/config/file/${encodeURIComponent(selectedFile)}`, {
        method: 'PUT',
        token,
        onUnauthorized: onLogout,
        body: {
          content,
          validate: true,
          reconfig: autoReconfig
        }
      });
      setOriginalContent(content);
      fetchFiles();
      if (res.reconfig && !res.reconfig.success) {
        onNotify('warning', `${selectedFile} saved, but rndc reconfig failed: ${res.reconfig.error}`);
      } else {
        onNotify('success', `${selectedFile} saved successfully${autoReconfig ? ' and applied' : ''}.`);
      }
    } catch (err) {
      const rolledBack = err.data && err.data.rolled_back;
      setValidationError(
        rolledBack
          ? `Syntax validation failed (changes rolled back): ${err.message}`
          : err.message
      );
      onNotify('error', rolledBack ? 'Validation failed — changes were rolled back.' : err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleValidate = async () => {
    setValidating(true);
    setValidationError(null);
    try {
      await apiRequest('/api/config/validate', {
        method: 'POST',
        token,
        onUnauthorized: onLogout
      });
      onNotify('success', 'named-checkconf passed with no errors.');
    } catch (err) {
      setValidationError(err.message);
      onNotify('error', 'Configuration syntax error detected.');
    } finally {
      setValidating(false);
    }
  };

  const handleRegenerate = async () => {
    const roleLabel = serviceInfo?.role || 'primary';
    const confirmed = await confirmAction({
      title: 'Regenerate Config from ENV?',
      text: `Overwrite rndc.key, tsig.key, named.conf, named.conf.options, and named.conf.view using environment variables for role "${roleLabel}"? Existing files will be backed up first.`,
      confirmText: 'Regenerate',
      danger: false
    });
    if (!confirmed) return;

    setRegenerating(true);
    setValidationError(null);
    try {
      const res = await apiRequest('/api/config/regenerate', {
        method: 'POST',
        token,
        onUnauthorized: onLogout,
        body: { validate: true, reconfig: autoReconfig }
      });
      await fetchFiles();
      if (selectedFile) {
        await fetchFileContent(selectedFile);
      }
      if (res.reconfig && !res.reconfig.success) {
        onNotify('warning', `Configs regenerated for ${roleLabel}, but rndc reconfig failed: ${res.reconfig.error}`);
      } else {
        onNotify('success', `Configs regenerated from ENV for role "${roleLabel}".`);
      }
    } catch (err) {
      setValidationError(err.message);
      onNotify('error', err.message);
    } finally {
      setRegenerating(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div className="lg:col-span-4 xl:col-span-3 space-y-4">
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
            <h2 className="text-xs font-semibold text-slate-600 uppercase tracking-wider">BIND9 Config Files</h2>
            <button
              onClick={fetchFiles}
              className="text-xs text-indigo-600 hover:text-indigo-800 font-medium"
            >
              Refresh
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {loadingList && files.length === 0 ? (
              <div className="p-6 text-center text-sm text-slate-500">Loading files...</div>
            ) : (
              files.map((file) => {
                const active = file.name === selectedFile;
                return (
                  <button
                    key={file.name}
                    onClick={() => handleSelectFile(file.name)}
                    className={`w-full text-left px-4 py-3 transition-colors flex items-center justify-between gap-2 ${
                      active
                        ? 'bg-indigo-50/90 border-l-4 border-indigo-600'
                        : 'hover:bg-slate-50 border-l-4 border-transparent'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className={`text-sm font-mono truncate ${active ? 'font-semibold text-indigo-900' : 'text-slate-700'}`}>
                        {file.name}
                      </p>
                      <p className="text-xs text-slate-400 mt-0.5">
                        {file.exists ? `${file.size} bytes` : 'Not found'}
                      </p>
                    </div>
                    {!file.editable && (
                      <span className="shrink-0 inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-amber-50 text-amber-700 ring-1 ring-amber-600/20">
                        Read-only
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
          <p className="text-xs font-semibold text-slate-700 uppercase tracking-wider">ENV Template Sync</p>
          <p className="text-xs text-slate-500 mt-1">
            Regenerate configuration files from environment variables for role <span className="font-mono font-semibold text-slate-700">{serviceInfo?.role || 'master'}</span>.
          </p>
          <button
            onClick={handleRegenerate}
            disabled={regenerating}
            className="mt-3 w-full px-3 py-2 rounded-lg text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 hover:bg-amber-100 disabled:opacity-50 transition-colors"
          >
            {regenerating ? 'Regenerating...' : 'Regenerate from ENV'}
          </button>
        </div>
      </div>

      <div className="lg:col-span-8 xl:col-span-9">
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden flex flex-col">
          <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="text-sm font-mono font-semibold text-slate-800">
                {selectedFile || 'Select a file'}
              </span>
              {isDirty && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-800">
                  Unsaved
                </span>
              )}
              {fileMeta && !fileMeta.editable && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-slate-200 text-slate-700">
                  Secret Masked & Read-Only
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={handleValidate}
                disabled={validating}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 disabled:opacity-50 transition-colors"
              >
                {validating ? 'Checking...' : 'Validate Config'}
              </button>

              {fileMeta?.editable && (
                <>
                  {isDirty && (
                    <button
                      onClick={() => {
                        setContent(originalContent);
                        setValidationError(null);
                      }}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 transition-colors"
                    >
                      Revert
                    </button>
                  )}
                  <button
                    onClick={handleSave}
                    disabled={saving || !isDirty}
                    className="px-3.5 py-1.5 rounded-lg text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 transition-colors shadow-sm"
                  >
                    {saving ? 'Saving...' : 'Save Changes'}
                  </button>
                </>
              )}
            </div>
          </div>

          {validationError && (
            <div className="px-5 py-3 bg-red-50 border-b border-red-200 text-xs font-mono text-red-700 whitespace-pre-wrap">
              {validationError}
            </div>
          )}

          <div className="p-4 bg-slate-950">
            {loadingFile ? (
              <div className="h-96 flex items-center justify-center text-slate-400 text-sm">
                Loading file content...
              </div>
            ) : (
              <textarea
                value={content}
                onChange={(e) => setContent(e.target.value)}
                readOnly={!fileMeta?.editable}
                spellCheck={false}
                className="w-full h-[28rem] bg-slate-950 text-slate-100 font-mono text-sm leading-relaxed focus:outline-none resize-y"
              />
            )}
          </div>

          {fileMeta?.editable && (
            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
              <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={autoReconfig}
                  onChange={(e) => setAutoReconfig(e.target.checked)}
                  className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <span>Run <code className="font-mono text-slate-800">rndc reconfig</code> after saving</span>
              </label>
              <span>Automatic backup & <code className="font-mono">named-checkconf</code> rollback enabled</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ConfigEditor;
