'use client';

import { useState } from 'react';
import { IconFolder, IconFiles, IconChevronRight, IconChevronDown, IconLock, Trash } from '@/components/icons';

function DeleteConfirmModal({ folderName, onConfirm, onCancel }) {
  return (
    <div className="confirm-overlay" onClick={onCancel}>
      <div className="confirm-modal" onClick={e => e.stopPropagation()}>
        <div className="confirm-icon">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#ef4444" strokeWidth="2">
            <polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>
            <path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4h6v2"/>
          </svg>
        </div>
        <div className="confirm-title">Delete folder</div>
        <div className="confirm-body">
          Are you sure you want to delete <strong>"{folderName}"</strong>?<br />This cannot be undone.
        </div>
        <div className="confirm-actions">
          <button className="confirm-btn-cancel" onClick={onCancel}>Cancel</button>
          <button className="confirm-btn-danger" onClick={onConfirm}>Delete</button>
        </div>
      </div>
    </div>
  );
}

const OrgIcon = () => (
  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ flexShrink: 0, opacity: 0.5 }}>
    <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/>
    <path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>
  </svg>
);

/* Recursive folder node */
function FolderNode({ folder, allFolders, activeFolderId, onSelect, depth = 0, onDelete, onRename }) {
  const children = allFolders.filter(f => f.parent_id === folder.id);
  const isActive  = activeFolderId === folder.id;
  const [expanded, setExpanded] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [renameVal, setRenameVal] = useState(folder.name);
  const [showCtx, setShowCtx] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const hasChildren = children.length > 0;

  return (
    <div>
      <div
        className={`fs-folder-row${isActive ? ' active' : ''}`}
        style={{ paddingLeft: 12 + depth * 14 }}
        onContextMenu={e => { e.preventDefault(); setShowCtx(true); }}
      >
        {/* Expand toggle */}
        <button
          className="fs-expand-btn"
          onClick={() => setExpanded(v => !v)}
          style={{ visibility: hasChildren ? 'visible' : 'hidden' }}
        >
          {expanded ? <IconChevronDown size={11} /> : <IconChevronRight size={11} />}
        </button>

        {/* Folder icon + name */}
        {renaming ? (
          <input
            className="fs-rename-input"
            value={renameVal}
            onChange={e => setRenameVal(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter') { onRename(folder.id, renameVal); setRenaming(false); }
              if (e.key === 'Escape') { setRenaming(false); setRenameVal(folder.name); }
            }}
            onBlur={() => { onRename(folder.id, renameVal); setRenaming(false); }}
            autoFocus
            onClick={e => e.stopPropagation()}
          />
        ) : (
          <button
            className="fs-folder-label"
            onClick={() => { onSelect(folder.id); setExpanded(true); }}
          >
            <IconFolder size={13} />
            <span>{folder.name}</span>
            {folder.visibility === 'organization'
              ? <OrgIcon />
              : <IconLock size={9} style={{ opacity: 0.35, flexShrink: 0 }} />
            }
          </button>
        )}
        <button
          className="fs-folder-del-btn"
          title="Delete folder"
          onClick={e => { e.stopPropagation(); setConfirmDelete(true); }}
        >
          <Trash />
        </button>

        {/* Context menu */}
        {showCtx && (
          <>
            <div className="fs-ctx-backdrop" onClick={() => setShowCtx(false)} />
            <div className="fs-ctx-menu">
              <button onClick={() => { setRenaming(true); setShowCtx(false); }}>Rename</button>
              <button className="danger" onClick={() => { setConfirmDelete(true); setShowCtx(false); }}>Delete</button>
            </div>
          </>
        )}
      </div>

      {/* Delete confirmation modal */}
      {confirmDelete && (
        <DeleteConfirmModal
          folderName={folder.name}
          onConfirm={() => { onDelete(folder.id); setConfirmDelete(false); }}
          onCancel={() => setConfirmDelete(false)}
        />
      )}

      {/* Children */}
      {expanded && children.map(child => (
        <FolderNode
          key={child.id}
          folder={child}
          allFolders={allFolders}
          activeFolderId={activeFolderId}
          onSelect={onSelect}
          depth={depth + 1}
          onDelete={onDelete}
          onRename={onRename}
        />
      ))}
    </div>
  );
}

export default function FolderSidebar({
  folders,
  activeFolderId,
  setActiveFolderId,
  activeTab,
  setActiveTab,
  onDeleteFolder,
  onRenameFolder,
}) {
  const rootFolders = folders.filter(f => !f.parent_id);

  return (
    <div className="files-sidebar">
      <div className="files-sidebar-title">Files</div>

      {/* Quick links */}
      <div className="fs-section">
        <button
          className={`fs-link${activeTab === 'all' && !activeFolderId ? ' active' : ''}`}
          onClick={() => { setActiveTab('all'); setActiveFolderId(null); }}
        >
          <IconFiles size={13} /> All Files
        </button>
        <button
          className={`fs-link${activeTab === 'recent' ? ' active' : ''}`}
          onClick={() => setActiveTab('recent')}
        >
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>
          </svg>
          Recent
        </button>
        <button
          className={`fs-link${activeTab === 'shared' ? ' active' : ''}`}
          onClick={() => setActiveTab('shared')}
        >
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/>
            <polyline points="16 6 12 2 8 6"/><line x1="12" y1="2" x2="12" y2="15"/>
          </svg>
          Shared with me
        </button>
      </div>

      {/* Folder tree */}
      {rootFolders.length > 0 && (
        <div className="fs-section">
          <div className="fs-section-label">Folders</div>
          {rootFolders.map(f => (
            <FolderNode
              key={f.id}
              folder={f}
              allFolders={folders}
              activeFolderId={activeFolderId}
              onSelect={setActiveFolderId}
              onDelete={onDeleteFolder}
              onRename={onRenameFolder}
            />
          ))}
        </div>
      )}
    </div>
  );
}
