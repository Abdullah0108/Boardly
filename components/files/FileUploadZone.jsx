'use client';

import { useState, useRef, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import { IconUploadCloud, X } from '@/components/icons';

const MAX_MB   = 50;
const BUCKET   = 'attachments'; // reuse existing bucket — no new bucket needed

/* ── helpers ── */
function progressColor(pct) {
  if (pct < 40) return '#3b82f6';
  if (pct < 80) return '#10b981';
  return '#22c55e';
}

export default function FileUploadZone({ workspaceId, folderId, userId, onUploaded, onClose }) {
  const [dragging,  setDragging]  = useState(false);
  const [queue,     setQueue]     = useState([]); // [{file, progress, status, error}]
  const inputRef = useRef(null);

  const addFiles = useCallback((files) => {
    const entries = Array.from(files).map(file => ({
      id: Math.random().toString(36).slice(2),
      file,
      progress: 0,
      status: 'pending', // pending | uploading | done | error
      error: '',
    }));
    setQueue(prev => [...prev, ...entries]);
  }, []);

  const handleDrop = (e) => {
    e.preventDefault();
    setDragging(false);
    addFiles(e.dataTransfer.files);
  };

  /* ── Upload a single entry ── */
  const uploadOne = async (entry) => {
    const { file, id } = entry;

    if (file.size > MAX_MB * 1024 * 1024) {
      setQueue(prev => prev.map(e => e.id === id ? { ...e, status: 'error', error: `Exceeds ${MAX_MB}MB limit` } : e));
      return;
    }

    setQueue(prev => prev.map(e => e.id === id ? { ...e, status: 'uploading', progress: 5 } : e));

    const ext  = file.name.split('.').pop();
    const path = `${workspaceId}/${userId}/${Date.now()}_${Math.random().toString(36).slice(2)}.${ext}`;

    // Simulate progress ticks while uploading
    const progressInterval = setInterval(() => {
      setQueue(prev => prev.map(e =>
        e.id === id && e.progress < 85
          ? { ...e, progress: e.progress + 10 }
          : e
      ));
    }, 200);

    // Some file types (docx, xlsx, etc.) return empty file.type — fall back to octet-stream
    const contentType = file.type || 'application/octet-stream';

    const { error: upErr } = await supabase.storage
      .from(BUCKET)
      .upload(path, file, { contentType, upsert: false });

    clearInterval(progressInterval);

    if (upErr) {
      setQueue(prev => prev.map(e => e.id === id ? { ...e, status: 'error', error: upErr.message, progress: 0 } : e));
      return;
    }

    const { data: { publicUrl } } = supabase.storage.from(BUCKET).getPublicUrl(path);

    setQueue(prev => prev.map(e => e.id === id ? { ...e, progress: 100, status: 'done' } : e));

    // Insert metadata into workspace_files
    const { data: fileRow } = await supabase.from('workspace_files').insert({
      workspace_id: workspaceId,
      folder_id:    folderId ?? null,
      name:         file.name,
      storage_path: path,
      url:          publicUrl,
      size:         file.size,
      mime_type:    file.type || 'application/octet-stream',
      uploaded_by:  userId,
    }).select('*, file_versions(id)').single();

    if (fileRow) onUploaded(fileRow);
  };

  const uploadAll = () => {
    queue.filter(e => e.status === 'pending').forEach(uploadOne);
  };

  const removeEntry = (id) => setQueue(prev => prev.filter(e => e.id !== id));

  return (
    <div className="fuz-wrap">
      {/* Drop zone */}
      <div
        className={`fuz-dropzone${dragging ? ' dragging' : ''}`}
        onDrop={handleDrop}
        onDragOver={e => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onClick={() => !queue.length && inputRef.current?.click()}
      >
        <IconUploadCloud size={28} />
        <div className="fuz-label">
          {dragging ? 'Drop files here' : 'Drag & drop files here, or click to browse'}
        </div>
        <div className="fuz-sub">Up to {MAX_MB}MB per file · Any file type</div>
        <button
          className="btn btn-ghost"
          style={{ marginTop: 8, fontSize: 12 }}
          onClick={e => { e.stopPropagation(); inputRef.current?.click(); }}
        >
          Browse files
        </button>
      </div>

      <input
        ref={inputRef}
        type="file"
        multiple
        style={{ display: 'none' }}
        onChange={e => addFiles(e.target.files)}
      />

      {/* Queue */}
      {queue.length > 0 && (
        <div className="fuz-queue">
          {queue.map(entry => (
            <div key={entry.id} className="fuz-entry">
              <div className="fuz-entry-name" title={entry.file.name}>{entry.file.name}</div>
              <div className="fuz-entry-size">{(entry.file.size / 1024).toFixed(0)} KB</div>

              {entry.status === 'uploading' && (
                <div className="fuz-progress-bar">
                  <div
                    className="fuz-progress-fill"
                    style={{ width: `${entry.progress}%`, background: progressColor(entry.progress) }}
                  />
                </div>
              )}
              {entry.status === 'done' && (
                <span className="fuz-status done">✓ Done</span>
              )}
              {entry.status === 'error' && (
                <span className="fuz-status error" title={entry.error}>✕ Failed</span>
              )}
              {(entry.status === 'pending' || entry.status === 'error') && (
                <button className="fuz-remove" onClick={() => removeEntry(entry.id)}><X /></button>
              )}
            </div>
          ))}

          <div className="fuz-actions">
            {queue.some(e => e.status === 'pending') && (
              <button className="btn btn-primary" style={{ fontSize: 13 }} onClick={uploadAll}>
                Upload {queue.filter(e => e.status === 'pending').length} file{queue.filter(e => e.status === 'pending').length !== 1 ? 's' : ''}
              </button>
            )}
            {queue.every(e => e.status === 'done') && (
              <button className="btn btn-ghost" style={{ fontSize: 13 }} onClick={onClose}>Done</button>
            )}
            <button className="btn btn-ghost" style={{ fontSize: 13 }} onClick={() => setQueue([])}>Clear</button>
          </div>
        </div>
      )}
    </div>
  );
}
