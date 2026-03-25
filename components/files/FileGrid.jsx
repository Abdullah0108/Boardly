'use client';

import { useState } from 'react';
import { IconFolder, IconFiles, IconFileImage, IconFileVideo, IconDownload, IconEdit2, IconMove, IconUsers, IconLock, Trash } from '@/components/icons';

const OrgBadge = () => (
  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ opacity: 0.5 }}>
    <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/>
    <path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>
  </svg>
);
import ShareModal from './ShareModal';

/* ── File type helpers ── */
export function fileIcon(mimeType = '', name = '') {
  const m = mimeType.toLowerCase();
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  if (m.startsWith('image/'))                          return { Icon: IconFileImage, color: '#10b981', label: 'Image' };
  if (m.startsWith('video/'))                          return { Icon: IconFileVideo, color: '#8b5cf6', label: 'Video' };
  if (m === 'application/pdf' || ext === 'pdf')        return { Icon: IconFiles,     color: '#ef4444', label: 'PDF' };
  if (['doc','docx'].includes(ext))                    return { Icon: IconFiles,     color: '#3b82f6', label: 'Word' };
  if (['xls','xlsx','csv'].includes(ext))              return { Icon: IconFiles,     color: '#10b981', label: 'Sheet' };
  if (['ppt','pptx'].includes(ext))                    return { Icon: IconFiles,     color: '#f59e0b', label: 'Slides' };
  if (['zip','rar','7z','tar','gz'].includes(ext))     return { Icon: IconFiles,     color: '#6b7280', label: 'Archive' };
  if (['mp3','wav','ogg','m4a'].includes(ext))         return { Icon: IconFiles,     color: '#ec4899', label: 'Audio' };
  return { Icon: IconFiles, color: 'var(--text3)', label: 'File' };
}

export function fmtSize(bytes = 0) {
  if (bytes < 1024)       return `${bytes} B`;
  if (bytes < 1024**2)    return `${(bytes/1024).toFixed(1)} KB`;
  if (bytes < 1024**3)    return `${(bytes/1024**2).toFixed(1)} MB`;
  return `${(bytes/1024**3).toFixed(2)} GB`;
}

function fmtDate(ts) {
  if (!ts) return '';
  return new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

/* ── Context menu ── */
function FileContextMenu({ file, folders, onDelete, onRename, onMove, onShare, onClose }) {
  const [movingTo, setMovingTo] = useState(false);

  return (
    <>
      <div className="fs-ctx-backdrop" onClick={onClose} />
      <div className="fs-ctx-menu">
        <button onClick={() => { onRename(file); onClose(); }}>
          <IconEdit2 size={12} /> Rename
        </button>
        <button onClick={() => setMovingTo(true)}>
          <IconMove size={12} /> Move to…
        </button>
        <button onClick={() => { onShare(file); onClose(); }}>
          <IconUsers size={12} /> Share
        </button>
        <a
          href={file.url}
          download={file.name}
          target="_blank"
          rel="noreferrer"
          className="fs-ctx-link"
          onClick={onClose}
        >
          <IconDownload size={12} /> Download
        </a>
        <div className="fs-ctx-divider" />
        <button className="danger" onClick={() => { onDelete(file); onClose(); }}>Delete</button>
      </div>
      {movingTo && (
        <div className="fs-move-dd">
          <div className="fs-move-dd-title">Move to folder</div>
          <button className="fs-move-opt" onClick={() => { onMove(file, null); onClose(); }}>
            <IconFolder size={12} /> Root (no folder)
          </button>
          {folders.map(f => (
            <button key={f.id} className="fs-move-opt" onClick={() => { onMove(file, f.id); onClose(); }}>
              <IconFolder size={12} /> {f.name}
            </button>
          ))}
        </div>
      )}
    </>
  );
}

/* ── Grid card ── */
function FileCard({ file, isSelected, onClick, onDelete, onRename, onMove, onShare, folders }) {
  const [ctx, setCtx] = useState(false);
  const [renamingInline, setRenamingInline] = useState(false);
  const [renameVal, setRenameVal] = useState(file.name);
  const { Icon, color } = fileIcon(file.mime_type, file.name);
  const isImage = file.mime_type?.startsWith('image/');

  return (
    <div
      className={`file-card${isSelected ? ' selected' : ''}`}
      onClick={() => !ctx && !renamingInline && onClick(file)}
      onContextMenu={e => { e.preventDefault(); e.stopPropagation(); setCtx(true); }}
    >
      {/* Thumbnail or icon */}
      <div className="file-card-thumb">
        {isImage ? (
          <img src={file.url} alt={file.name} className="file-card-img" />
        ) : (
          <div className="file-card-icon" style={{ color }}>
            <Icon size={32} />
          </div>
        )}
      </div>

      {/* Name */}
      <div className="file-card-body">
        {renamingInline ? (
          <input
            className="file-rename-input"
            value={renameVal}
            onChange={e => setRenameVal(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter') { onRename(file, renameVal); setRenamingInline(false); }
              if (e.key === 'Escape') { setRenamingInline(false); setRenameVal(file.name); }
            }}
            onBlur={() => { onRename(file, renameVal); setRenamingInline(false); }}
            autoFocus
            onClick={e => e.stopPropagation()}
          />
        ) : (
          <div className="file-card-name" title={file.name}>{file.name}</div>
        )}
        <div className="file-card-meta">{fmtSize(file.size)}</div>
      </div>

      {/* Delete button — visible on hover */}
      <button
        className="file-card-del-btn"
        title="Delete file"
        onClick={e => {
          e.stopPropagation();
          if (window.confirm(`Delete "${file.name}"?`)) onDelete(file);
        }}
      >
        <Trash />
      </button>

      {ctx && (
        <FileContextMenu
          file={file}
          folders={folders}
          onDelete={onDelete}
          onRename={(f) => { setRenamingInline(true); setRenameVal(f.name); }}
          onMove={onMove}
          onShare={onShare}
          onClose={() => setCtx(false)}
        />
      )}
    </div>
  );
}

/* ── List row ── */
function FileRow({ file, isSelected, onClick, onDelete, onRename, onMove, onShare, folders, allMembers }) {
  const [ctx, setCtx] = useState(false);
  const [renamingInline, setRenamingInline] = useState(false);
  const [renameVal, setRenameVal] = useState(file.name);
  const { Icon, color, label } = fileIcon(file.mime_type, file.name);
  const uploader = allMembers?.find(m => m.user_id === file.uploaded_by);

  return (
    <div
      className={`file-row${isSelected ? ' selected' : ''}`}
      onClick={() => !ctx && !renamingInline && onClick(file)}
      onContextMenu={e => { e.preventDefault(); e.stopPropagation(); setCtx(true); }}
    >
      <div className="file-row-icon" style={{ color }}><Icon size={16} /></div>

      <div className="file-row-name">
        {renamingInline ? (
          <input
            className="file-rename-input"
            value={renameVal}
            onChange={e => setRenameVal(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter') { onRename(file, renameVal); setRenamingInline(false); }
              if (e.key === 'Escape') { setRenamingInline(false); setRenameVal(file.name); }
            }}
            onBlur={() => { onRename(file, renameVal); setRenamingInline(false); }}
            autoFocus
            onClick={e => e.stopPropagation()}
          />
        ) : (
          <span>{file.name}</span>
        )}
      </div>

      <div className="file-row-type">{label}</div>
      <div className="file-row-size">{fmtSize(file.size)}</div>
      <div className="file-row-date">{fmtDate(file.created_at)}</div>
      <div className="file-row-owner">{uploader?.full_name || '—'}</div>
      <div className="file-row-actions">
        <button
          className="file-row-del-btn"
          title="Delete file"
          onClick={e => {
            e.stopPropagation();
            if (window.confirm(`Delete "${file.name}"?`)) onDelete(file);
          }}
        >
          <Trash />
        </button>
      </div>

      {ctx && (
        <FileContextMenu
          file={file}
          folders={folders}
          onDelete={onDelete}
          onRename={(f) => { setRenamingInline(true); setRenameVal(f.name); }}
          onMove={onMove}
          onShare={onShare}
          onClose={() => setCtx(false)}
        />
      )}
    </div>
  );
}

/* ── Main FileGrid component ── */
export default function FileGrid({
  files,
  folders,
  folders_all,
  viewMode,
  loading,
  allMembers,
  selectedFileId,
  onFileClick,
  onFolderClick,
  onDelete,
  onDeleteFolder,
  onRename,
  onMove,
  currentUserId,
  workspaceId,
}) {
  const [shareTarget, setShareTarget] = useState(null); // { id, name, type: 'file'|'folder' }

  if (loading) {
    return (
      <div className="files-grid-loading">
        <div className="spinner" /> Loading files…
      </div>
    );
  }

  const isEmpty = files.length === 0 && folders.length === 0;

  if (isEmpty) {
    return (
      <div className="files-empty">
        <div className="files-empty-icon">
          <IconFiles size={40} />
        </div>
        <div className="files-empty-title">No files here yet</div>
        <div className="files-empty-sub">Upload files or create a folder to get started</div>
      </div>
    );
  }

  if (viewMode === 'list') {
    return (
      <div className="files-list-wrap">
        {/* Header */}
        <div className="file-list-header">
          <div className="file-row-icon" />
          <div className="file-row-name">Name</div>
          <div className="file-row-type">Type</div>
          <div className="file-row-size">Size</div>
          <div className="file-row-date">Modified</div>
          <div className="file-row-owner">Owner</div>
          <div />
        </div>
        {/* Folders first */}
        {folders.map(f => (
          <div key={f.id} className="file-row folder-row" onClick={() => onFolderClick(f)}>
            <div className="file-row-icon" style={{ color: '#f59e0b' }}><IconFolder size={16} /></div>
            <div className="file-row-name" style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
              {f.name}
              {f.visibility === 'organization'
                ? <OrgBadge />
                : <IconLock size={9} style={{ opacity: 0.35 }} />
              }
            </div>
            <div className="file-row-type">Folder</div>
            <div className="file-row-size">—</div>
            <div className="file-row-date">{fmtDate(f.created_at)}</div>
            <div className="file-row-owner">
              <button
                className="ibtn"
                title="Share folder"
                onClick={e => { e.stopPropagation(); setShareTarget({ id: f.id, name: f.name, type: 'folder' }); }}
                style={{ padding: '3px 8px', borderRadius: 6, fontSize: 11, gap: 4, background: 'var(--surface2)', border: '1px solid var(--border)' }}
              >
                <IconUsers size={11} /> Share
              </button>
            </div>
            <div className="file-row-actions">
              <button
                className="file-row-del-btn"
                title="Delete folder"
                onClick={e => {
                  e.stopPropagation();
                  if (window.confirm(`Delete folder "${f.name}"?`)) onDeleteFolder?.(f.id);
                }}
              >
                <Trash />
              </button>
            </div>
          </div>
        ))}
        {/* Files */}
        {files.map(f => (
          <FileRow
            key={f.id}
            file={f}
            isSelected={f.id === selectedFileId}
            onClick={onFileClick}
            onDelete={onDelete}
            onRename={onRename}
            onMove={onMove}
            onShare={(file) => setShareTarget({ id: file.id, name: file.name, type: 'file' })}
            folders={folders_all}
            allMembers={allMembers}
          />
        ))}
        {shareTarget && (
          <ShareModal
            entityType={shareTarget.type}
            entityId={shareTarget.id}
            entityName={shareTarget.name}
            workspaceId={workspaceId}
            currentUserId={currentUserId}
            allMembers={allMembers}
            onClose={() => setShareTarget(null)}
          />
        )}
      </div>
    );
  }

  // Grid view
  return (
    <>
      <div className="files-grid-wrap">
        {/* Folders */}
        {folders.map(f => (
          <div
            key={f.id}
            className="file-card folder-card"
            onClick={() => onFolderClick(f)}
            onContextMenu={e => { e.preventDefault(); setShareTarget({ id: f.id, name: f.name, type: 'folder' }); }}
          >
            <div className="file-card-thumb">
              <div className="file-card-icon" style={{ color: '#f59e0b' }}>
                <IconFolder size={36} />
              </div>
            </div>
            <div className="file-card-body">
              <div className="file-card-name" title={f.name}>{f.name}</div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div className="file-card-meta" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  {f.visibility === 'organization' ? <OrgBadge /> : <IconLock size={9} style={{ opacity: 0.35 }} />}
                  {f.visibility === 'organization' ? 'Organization' : 'Private'}
                </div>
                <button
                  className="ibtn"
                  title="Share"
                  onClick={e => { e.stopPropagation(); setShareTarget({ id: f.id, name: f.name, type: 'folder' }); }}
                  style={{ padding: '2px 5px', borderRadius: 5, fontSize: 10, opacity: .7 }}
                >
                  <IconUsers size={10} />
                </button>
              </div>
            </div>
          </div>
        ))}
        {/* Files */}
        {files.map(f => (
          <FileCard
            key={f.id}
            file={f}
            isSelected={f.id === selectedFileId}
            onClick={onFileClick}
            onDelete={onDelete}
            onRename={onRename}
            onMove={onMove}
            onShare={(file) => setShareTarget({ id: file.id, name: file.name, type: 'file' })}
            folders={folders_all}
          />
        ))}
      </div>

      {/* Share modal */}
      {shareTarget && (
        <ShareModal
          entityType={shareTarget.type}
          entityId={shareTarget.id}
          entityName={shareTarget.name}
          workspaceId={workspaceId}
          currentUserId={currentUserId}
          allMembers={allMembers}
          onClose={() => setShareTarget(null)}
        />
      )}
    </>
  );
}
