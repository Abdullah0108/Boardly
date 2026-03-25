'use client';

import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import FolderSidebar from './FolderSidebar';
import FileGrid     from './FileGrid';
import FileUploadZone from './FileUploadZone';
import FileDetailDrawer from './FileDetailDrawer';
import { IconFolderPlus, IconUploadCloud, IconGridView, IconListView, SearchI } from '@/components/icons';

/* ── small search icon inline ── */
const SearchIcon = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
  </svg>
);

export default function FilesView({ workspace, user, member, allMembers }) {
  const [folders,       setFolders]       = useState([]);
  const [files,         setFiles]         = useState([]);
  const [activeFolderId, setActiveFolderId] = useState(null); // null = root
  const [selectedFile,  setSelectedFile]  = useState(null);
  const [viewMode,      setViewMode]      = useState('grid'); // 'grid' | 'list'
  const [search,        setSearch]        = useState('');
  const [loading,       setLoading]       = useState(false);
  const [showUpload,    setShowUpload]     = useState(false);
  const [activeTab,     setActiveTab]     = useState('all'); // 'all' | 'recent' | 'shared'
  const [newFolderName, setNewFolderName] = useState('');
  const [showNewFolder, setShowNewFolder] = useState(false);
  const [folderVisibility, setFolderVisibility] = useState('private'); // 'private' | 'organization'

  const wsId = workspace?.id;

  /* ── Load folders ── own + organization + explicitly shared ── */
  const loadFolders = useCallback(async () => {
    if (!wsId || !user?.id) return;

    // 1. Folders the current user created (any visibility)
    const { data: owned } = await supabase
      .from('workspace_folders')
      .select('*')
      .eq('workspace_id', wsId)
      .eq('created_by', user.id)
      .order('name');

    // 2. Organization folders created by others (visible to all workspace members)
    const { data: orgFolders } = await supabase
      .from('workspace_folders')
      .select('*')
      .eq('workspace_id', wsId)
      .eq('visibility', 'organization')
      .order('name');

    // 3. Explicitly shared private folders
    const { data: sharedLinks } = await supabase
      .from('file_shares')
      .select('entity_id')
      .eq('entity_type', 'folder')
      .eq('user_id', user.id)
      .eq('workspace_id', wsId);

    const sharedIds = (sharedLinks ?? []).map(s => s.entity_id);
    let sharedFolders = [];
    if (sharedIds.length > 0) {
      const { data } = await supabase
        .from('workspace_folders')
        .select('*')
        .in('id', sharedIds);
      sharedFolders = data ?? [];
    }

    // Merge, dedup by id
    const seen = new Set();
    const merged = [];
    for (const f of [...(owned ?? []), ...(orgFolders ?? []), ...sharedFolders]) {
      if (!seen.has(f.id)) { seen.add(f.id); merged.push(f); }
    }
    setFolders(merged);
  }, [wsId, user?.id]);

  /* ── Load files ── only show: own + explicitly shared with me ── */
  const loadFiles = useCallback(async () => {
    if (!wsId || !user?.id) return;
    setLoading(true);

    if (activeTab === 'shared') {
      // "Shared with me" tab — files other people shared with this user
      const { data: sharedLinks } = await supabase
        .from('file_shares')
        .select('entity_id')
        .eq('entity_type', 'file')
        .eq('user_id', user.id)
        .eq('workspace_id', wsId);

      const ids = (sharedLinks ?? []).map(s => s.entity_id);
      if (!ids.length) { setFiles([]); setLoading(false); return; }

      const { data } = await supabase
        .from('workspace_files')
        .select('*, file_versions(id)')
        .in('id', ids)
        .eq('is_archived', false)
        .order('created_at', { ascending: false });
      setFiles(data ?? []);
      setLoading(false);
      return;
    }

    // Own files only (recent or folder view)
    let query = supabase
      .from('workspace_files')
      .select('*, file_versions(id)')
      .eq('workspace_id', wsId)
      .eq('uploaded_by', user.id)
      .eq('is_archived', false)
      .order('created_at', { ascending: false });

    if (activeTab === 'all') {
      if (activeFolderId) query = query.eq('folder_id', activeFolderId);
      else query = query.is('folder_id', null);
    } else if (activeTab === 'recent') {
      query = query.limit(30);
    }

    const { data } = await query;
    setFiles(data ?? []);
    setLoading(false);
  }, [wsId, activeFolderId, activeTab, user?.id]);

  useEffect(() => { loadFolders(); }, [loadFolders]);
  useEffect(() => { loadFiles(); }, [loadFiles]);

  /* ── Filtered files by search ── */
  const visibleFiles = search
    ? files.filter(f => f.name.toLowerCase().includes(search.toLowerCase()))
    : files;

  /* ── Breadcrumb path ── */
  const buildBreadcrumb = () => {
    if (!activeFolderId) return [];
    const path = [];
    let current = folders.find(f => f.id === activeFolderId);
    while (current) {
      path.unshift(current);
      current = current.parent_id ? folders.find(f => f.id === current.parent_id) : null;
    }
    return path;
  };
  const breadcrumb = buildBreadcrumb();

  /* ── Create folder ── */
  const createFolder = async () => {
    const name = newFolderName.trim();
    if (!name) return;
    const { data } = await supabase.from('workspace_folders').insert({
      workspace_id: wsId,
      name,
      parent_id: activeFolderId ?? null,
      created_by: user.id,
      visibility: folderVisibility,
    }).select().single();
    if (data) {
      setFolders(prev => [...prev, data]);
      setNewFolderName('');
      setShowNewFolder(false);
      setFolderVisibility('private');
    }
  };

  /* ── After upload ── */
  const onUploaded = (newFile) => {
    setFiles(prev => [newFile, ...prev]);
    setShowUpload(false);
  };

  /* ── Delete file ── */
  const onDelete = async (file) => {
    await supabase.storage.from('attachments').remove([file.storage_path]);
    await supabase.from('workspace_files').delete().eq('id', file.id);
    setFiles(prev => prev.filter(f => f.id !== file.id));
    if (selectedFile?.id === file.id) setSelectedFile(null);
  };

  /* ── Rename file ── */
  const onRename = async (file, newName) => {
    const { data } = await supabase.from('workspace_files')
      .update({ name: newName, updated_at: new Date().toISOString() })
      .eq('id', file.id).select().single();
    if (data) {
      setFiles(prev => prev.map(f => f.id === data.id ? { ...f, name: data.name } : f));
      if (selectedFile?.id === data.id) setSelectedFile(d => ({ ...d, name: data.name }));
    }
  };

  /* ── Move file to folder ── */
  const onMove = async (file, targetFolderId) => {
    await supabase.from('workspace_files')
      .update({ folder_id: targetFolderId, updated_at: new Date().toISOString() })
      .eq('id', file.id);
    setFiles(prev => prev.filter(f => f.id !== file.id)); // remove from current view
    if (selectedFile?.id === file.id) setSelectedFile(null);
  };

  /* ── Delete folder ── */
  const onDeleteFolder = async (folderId) => {
    await supabase.from('workspace_folders').delete().eq('id', folderId);
    setFolders(prev => prev.filter(f => f.id !== folderId));
    if (activeFolderId === folderId) setActiveFolderId(null);
  };

  return (
    <div className="files-layout">
      {/* ── Folder sidebar ── */}
      <FolderSidebar
        folders={folders}
        activeFolderId={activeFolderId}
        setActiveFolderId={(id) => { setActiveFolderId(id); setActiveTab('all'); setSelectedFile(null); }}
        activeTab={activeTab}
        setActiveTab={(t) => { setActiveTab(t); setActiveFolderId(null); setSelectedFile(null); }}
        onDeleteFolder={onDeleteFolder}
        onRenameFolder={async (id, name) => {
          await supabase.from('workspace_folders').update({ name }).eq('id', id);
          setFolders(prev => prev.map(f => f.id === id ? { ...f, name } : f));
        }}
      />

      {/* ── Main area ── */}
      <div className="files-main">
        {/* Top bar */}
        <div className="files-topbar">
          {/* Breadcrumb */}
          <div className="files-breadcrumb">
            <button
              className={`files-bc-item${!activeFolderId && activeTab === 'all' ? ' active' : ''}`}
              onClick={() => { setActiveFolderId(null); setActiveTab('all'); }}
            >
              Files
            </button>
            {activeTab === 'recent' && <><span className="files-bc-sep">/</span><span className="files-bc-item active">Recent</span></>}
            {activeTab === 'shared' && <><span className="files-bc-sep">/</span><span className="files-bc-item active">Shared with me</span></>}
            {breadcrumb.map(f => (
              <span key={f.id} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <span className="files-bc-sep">/</span>
                <button
                  className={`files-bc-item${activeFolderId === f.id ? ' active' : ''}`}
                  onClick={() => setActiveFolderId(f.id)}
                >{f.name}</button>
              </span>
            ))}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginLeft: 'auto' }}>
            {/* Search */}
            <div className="files-search">
              <SearchIcon />
              <input
                className="files-search-input"
                placeholder="Search files…"
                value={search}
                onChange={e => setSearch(e.target.value)}
              />
            </div>

            {/* View toggle */}
            <div className="files-view-toggle">
              <button
                className={`files-toggle-btn${viewMode === 'grid' ? ' active' : ''}`}
                onClick={() => setViewMode('grid')}
                title="Grid view"
              >
                <IconGridView size={13} />
              </button>
              <button
                className={`files-toggle-btn${viewMode === 'list' ? ' active' : ''}`}
                onClick={() => setViewMode('list')}
                title="List view"
              >
                <IconListView size={13} />
              </button>
            </div>

            {/* New folder */}
            <button
              className="ibtn"
              title="New folder"
              onClick={() => setShowNewFolder(v => !v)}
              style={{ padding: '5px 10px', borderRadius: 7, background: 'var(--surface2)', border: '1px solid var(--border)', fontSize: 12, gap: 5 }}
            >
              <IconFolderPlus size={13} /> Folder
            </button>

            {/* Upload */}
            <button
              className="btn btn-primary"
              onClick={() => setShowUpload(v => !v)}
              style={{ gap: 6, fontSize: 13 }}
            >
              <IconUploadCloud size={14} /> Upload
            </button>
          </div>
        </div>

        {/* New folder input */}
        {showNewFolder && (
          <div style={{ padding: '0 20px 12px' }}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <input
                className="finput"
                style={{ maxWidth: 240 }}
                placeholder="Folder name"
                value={newFolderName}
                onChange={e => setNewFolderName(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && createFolder()}
                autoFocus
              />
              {/* Visibility toggle */}
              <div className="folder-vis-toggle">
                <button
                  className={`folder-vis-btn${folderVisibility === 'private' ? ' active' : ''}`}
                  onClick={() => setFolderVisibility('private')}
                  title="Only you can see this folder"
                >
                  <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
                  Private
                </button>
                <button
                  className={`folder-vis-btn${folderVisibility === 'organization' ? ' active' : ''}`}
                  onClick={() => setFolderVisibility('organization')}
                  title="All workspace members can see this folder"
                >
                  <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
                  Organization
                </button>
              </div>
              <button className="btn btn-primary" style={{ padding: '6px 14px', fontSize: 12 }} onClick={createFolder}>Create</button>
              <button className="btn btn-ghost" style={{ padding: '6px 14px', fontSize: 12 }} onClick={() => { setShowNewFolder(false); setNewFolderName(''); setFolderVisibility('private'); }}>Cancel</button>
            </div>
            <div style={{ fontSize: 11, color: 'var(--text3)', marginTop: 5 }}>
              {folderVisibility === 'private'
                ? 'Only you can see this folder. Share it manually with specific people.'
                : 'All members of this workspace can see and access this folder.'}
            </div>
          </div>
        )}

        {/* Upload zone */}
        {showUpload && (
          <div style={{ padding: '0 20px 16px' }}>
            <FileUploadZone
              workspaceId={wsId}
              folderId={activeFolderId}
              userId={user?.id}
              onUploaded={onUploaded}
              onClose={() => setShowUpload(false)}
            />
          </div>
        )}

        {/* File grid / list */}
        <FileGrid
          files={visibleFiles}
          folders={folders.filter(f =>
            activeTab === 'all' &&
            (activeFolderId ? f.parent_id === activeFolderId : !f.parent_id)
          )}
          viewMode={viewMode}
          loading={loading}
          allMembers={allMembers}
          selectedFileId={selectedFile?.id}
          onFileClick={setSelectedFile}
          onFolderClick={(f) => setActiveFolderId(f.id)}
          onDelete={onDelete}
          onDeleteFolder={onDeleteFolder}
          onRename={onRename}
          onMove={onMove}
          folders_all={folders}
          currentUserId={user?.id}
          workspaceId={wsId}
        />
      </div>

      {/* ── File detail drawer ── */}
      {selectedFile && (
        <FileDetailDrawer
          file={selectedFile}
          allMembers={allMembers}
          workspaceId={wsId}
          currentUserId={user?.id}
          onClose={() => setSelectedFile(null)}
          onDelete={onDelete}
          onRename={onRename}
          onFileUpdated={(updated) => {
            setFiles(prev => prev.map(f => f.id === updated.id ? updated : f));
            setSelectedFile(updated);
          }}
        />
      )}
    </div>
  );
}
