'use client';

import { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { X, IconFiles, IconFolder } from '@/components/icons';
import { fileIcon, fmtSize } from './FileGrid';

const SearchIcon = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
  </svg>
);

/**
 * FilePicker — modal to search & pick existing workspace files to attach
 *
 * Props:
 *   workspaceId   string
 *   userId        string
 *   onPick        (file) => void  — called with the selected file object
 *   onClose       () => void
 *   title         string (optional)
 */
export default function FilePicker({ workspaceId, userId, onPick, onClose, title = 'Pick a file' }) {
  const [files,   setFiles]   = useState([]);
  const [folders, setFolders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search,  setSearch]  = useState('');
  const [folderId, setFolderId] = useState(null);

  useEffect(() => {
    supabase
      .from('workspace_folders')
      .select('*')
      .eq('workspace_id', workspaceId)
      .order('name')
      .then(({ data }) => setFolders(data ?? []));
  }, [workspaceId]);

  useEffect(() => {
    setLoading(true);
    let q = supabase
      .from('workspace_files')
      .select('*')
      .eq('workspace_id', workspaceId)
      .eq('is_archived', false)
      .order('created_at', { ascending: false });

    if (search) {
      q = q.ilike('name', `%${search}%`);
    } else {
      if (folderId) q = q.eq('folder_id', folderId);
      else q = q.is('folder_id', null);
    }

    q.then(({ data }) => { setFiles(data ?? []); setLoading(false); });
  }, [workspaceId, folderId, search]);

  const breadcrumb = (() => {
    if (!folderId) return [];
    const path = [];
    let cur = folders.find(f => f.id === folderId);
    while (cur) {
      path.unshift(cur);
      cur = cur.parent_id ? folders.find(f => f.id === cur.parent_id) : null;
    }
    return path;
  })();

  const subFolders = search ? [] : folders.filter(f =>
    folderId ? f.parent_id === folderId : !f.parent_id
  );

  return (
    <div className="overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="modal" style={{ width: 560, maxHeight: '80vh', display: 'flex', flexDirection: 'column' }}>
        {/* Header */}
        <div className="modal-hd">
          <div style={{ fontWeight: 700, fontSize: 15 }}>{title}</div>
          <button className="ibtn" onClick={onClose}><X /></button>
        </div>

        {/* Search */}
        <div style={{ padding: '8px 16px', borderBottom: '1px solid var(--border)' }}>
          <div className="files-search" style={{ width: '100%' }}>
            <SearchIcon />
            <input
              className="files-search-input"
              placeholder="Search files…"
              value={search}
              onChange={e => setSearch(e.target.value)}
              autoFocus
            />
            {search && (
              <button className="ibtn" style={{ padding: 2 }} onClick={() => setSearch('')}><X /></button>
            )}
          </div>
        </div>

        {/* Breadcrumb */}
        {!search && (
          <div className="files-breadcrumb" style={{ padding: '6px 16px', borderBottom: '1px solid var(--border)' }}>
            <button
              className={`files-bc-item${!folderId ? ' active' : ''}`}
              onClick={() => setFolderId(null)}
            >Files</button>
            {breadcrumb.map(f => (
              <span key={f.id} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <span className="files-bc-sep">/</span>
                <button className={`files-bc-item${folderId === f.id ? ' active' : ''}`} onClick={() => setFolderId(f.id)}>
                  {f.name}
                </button>
              </span>
            ))}
          </div>
        )}

        {/* File list */}
        <div className="modal-body" style={{ flex: 1, overflowY: 'auto', padding: '8px 0' }}>
          {loading ? (
            <div className="files-grid-loading"><div className="spinner" /> Loading…</div>
          ) : (
            <>
              {/* Sub-folders */}
              {subFolders.map(f => (
                <div key={f.id} className="fp-row folder" onClick={() => setFolderId(f.id)}>
                  <div className="fp-icon" style={{ color: '#f59e0b' }}><IconFolder size={16} /></div>
                  <div className="fp-name">{f.name}</div>
                  <div className="fp-meta">Folder</div>
                </div>
              ))}
              {/* Files */}
              {files.length === 0 && subFolders.length === 0 && (
                <div style={{ textAlign: 'center', padding: '32px 16px', color: 'var(--text3)', fontSize: 13 }}>
                  {search ? 'No files match your search.' : 'No files in this folder.'}
                </div>
              )}
              {files.map(f => {
                const { Icon, color } = fileIcon(f.mime_type, f.name);
                return (
                  <div key={f.id} className="fp-row" onClick={() => { onPick(f); onClose(); }}>
                    <div className="fp-icon" style={{ color }}><Icon size={16} /></div>
                    <div className="fp-name">{f.name}</div>
                    <div className="fp-meta">{fmtSize(f.size)}</div>
                  </div>
                );
              })}
            </>
          )}
        </div>

        <div className="modal-ft">
          <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
        </div>
      </div>
    </div>
  );
}
