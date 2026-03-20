'use client';

import { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { X, IconDownload, IconEdit2, IconHistory, IconUploadCloud } from '@/components/icons';
import { fileIcon, fmtSize } from './FileGrid';

function fmtDate(ts) {
  if (!ts) return '—';
  return new Date(ts).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

/* ── Preview renderer ── */
function FilePreview({ file }) {
  const isImage = file.mime_type?.startsWith('image/');
  const isPdf   = file.mime_type === 'application/pdf' || file.name?.endsWith('.pdf');
  const isVideo = file.mime_type?.startsWith('video/');
  const isAudio = file.mime_type?.startsWith('audio/');
  const isText  = ['text/plain','text/markdown','text/csv','application/json'].includes(file.mime_type)
    || /\.(txt|md|csv|json|js|ts|jsx|tsx|css|html|xml)$/i.test(file.name ?? '');

  if (isImage) return (
    <div className="fdd-preview-img-wrap">
      <img src={file.url} alt={file.name} className="fdd-preview-img" />
    </div>
  );

  if (isPdf) return (
    <div className="fdd-preview-pdf">
      <iframe src={file.url} title={file.name} className="fdd-pdf-frame" />
    </div>
  );

  if (isVideo) return (
    <div className="fdd-preview-video">
      <video src={file.url} controls className="fdd-video" />
    </div>
  );

  if (isAudio) return (
    <div className="fdd-preview-audio">
      <audio src={file.url} controls style={{ width: '100%' }} />
    </div>
  );

  const { Icon, color, label } = fileIcon(file.mime_type, file.name);
  return (
    <div className="fdd-preview-generic">
      <div style={{ color }}><Icon size={56} /></div>
      <div className="fdd-preview-label">{label} file</div>
      <a
        href={file.url}
        download={file.name}
        target="_blank"
        rel="noreferrer"
        className="btn btn-primary"
        style={{ marginTop: 12, fontSize: 13, gap: 6 }}
      >
        <IconDownload size={14} /> Download
      </a>
    </div>
  );
}

/* ── Versions panel ── */
function VersionsPanel({ fileId, allMembers }) {
  const [versions, setVersions] = useState([]);
  const [loading,  setLoading]  = useState(true);

  useEffect(() => {
    supabase
      .from('file_versions')
      .select('*')
      .eq('file_id', fileId)
      .order('version_num', { ascending: false })
      .then(({ data }) => { setVersions(data ?? []); setLoading(false); });
  }, [fileId]);

  if (loading) return <div style={{ fontSize: 13, color: 'var(--text3)', padding: 12 }}>Loading…</div>;
  if (!versions.length) return <div style={{ fontSize: 13, color: 'var(--text3)', padding: 12 }}>No version history.</div>;

  return (
    <div className="fdd-versions">
      {versions.map(v => {
        const uploader = allMembers?.find(m => m.user_id === v.uploaded_by);
        return (
          <div key={v.id} className="fdd-version-row">
            <div className="fdd-version-num">v{v.version_num}</div>
            <div className="fdd-version-info">
              <div style={{ fontSize: 12, fontWeight: 500 }}>{uploader?.full_name || 'Unknown'}</div>
              <div style={{ fontSize: 11, color: 'var(--text3)' }}>{fmtDate(v.created_at)}</div>
              {v.note && <div style={{ fontSize: 11, color: 'var(--text3)', fontStyle: 'italic' }}>{v.note}</div>}
            </div>
            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <span style={{ fontSize: 11, color: 'var(--text3)' }}>{fmtSize(v.size)}</span>
              <a href={v.url} download target="_blank" rel="noreferrer" className="ibtn" title="Download this version">
                <IconDownload size={12} />
              </a>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* ── Replace file (new version) ── */
function ReplaceFile({ file, userId, onVersionAdded }) {
  const [uploading, setUploading] = useState(false);
  const [note, setNote]           = useState('');
  const inputRef = useState(null);

  const upload = async (files) => {
    const newFile = files[0];
    if (!newFile) return;
    setUploading(true);

    const ext  = newFile.name.split('.').pop();
    const path = `${file.workspace_id}/${userId}/${Date.now()}_${Math.random().toString(36).slice(2)}.${ext}`;

    const { error } = await supabase.storage
      .from('workspace-files')
      .upload(path, newFile, { contentType: newFile.type });

    if (error) { setUploading(false); return; }

    const { data: { publicUrl } } = supabase.storage.from('workspace-files').getPublicUrl(path);

    // Get current max version
    const { data: vRows } = await supabase
      .from('file_versions')
      .select('version_num')
      .eq('file_id', file.id)
      .order('version_num', { ascending: false })
      .limit(1);

    const nextVersion = (vRows?.[0]?.version_num ?? 1) + 1;

    // Insert current file as a version first (if no versions yet, save v1 of current)
    if (!vRows || vRows.length === 0) {
      await supabase.from('file_versions').insert({
        file_id:      file.id,
        version_num:  1,
        storage_path: file.storage_path,
        url:          file.url,
        size:         file.size,
        uploaded_by:  file.uploaded_by,
        note:         'Original',
      });
    }

    // Insert new version record
    await supabase.from('file_versions').insert({
      file_id:      file.id,
      version_num:  nextVersion,
      storage_path: path,
      url:          publicUrl,
      size:         newFile.size,
      uploaded_by:  userId,
      note:         note.trim() || null,
    });

    // Update the main file record
    await supabase.from('workspace_files').update({
      storage_path: path,
      url:          publicUrl,
      size:         newFile.size,
      mime_type:    newFile.type,
      updated_at:   new Date().toISOString(),
    }).eq('id', file.id);

    onVersionAdded({ url: publicUrl, size: newFile.size, mime_type: newFile.type, storage_path: path });
    setUploading(false);
    setNote('');
  };

  return (
    <div className="fdd-replace-wrap">
      <input
        className="finput"
        style={{ fontSize: 12 }}
        placeholder="Version note (optional)"
        value={note}
        onChange={e => setNote(e.target.value)}
      />
      <label className="btn btn-ghost" style={{ fontSize: 12, cursor: 'pointer' }}>
        <IconUploadCloud size={13} />
        {uploading ? 'Uploading…' : 'Upload new version'}
        <input type="file" style={{ display: 'none' }} onChange={e => upload(Array.from(e.target.files))} disabled={uploading} />
      </label>
    </div>
  );
}

/* ── Main FileDetailDrawer ── */
export default function FileDetailDrawer({
  file,
  allMembers,
  workspaceId,
  currentUserId,
  onClose,
  onDelete,
  onRename,
  onFileUpdated,
}) {
  const [tab, setTab]           = useState('preview'); // 'preview' | 'versions'
  const [renaming, setRenaming] = useState(false);
  const [renameVal, setRenameVal] = useState(file.name);
  const [linkedEntities, setLinkedEntities] = useState([]);

  const uploader = allMembers?.find(m => m.user_id === file.uploaded_by);
  const { Icon, color, label } = fileIcon(file.mime_type, file.name);

  useEffect(() => {
    setRenameVal(file.name);
    setTab('preview');
  }, [file.id]);

  // Load linked entities
  useEffect(() => {
    supabase
      .from('file_links')
      .select('*')
      .eq('file_id', file.id)
      .then(({ data }) => setLinkedEntities(data ?? []));
  }, [file.id]);

  const submitRename = async () => {
    const trimmed = renameVal.trim();
    if (trimmed && trimmed !== file.name) await onRename(file, trimmed);
    setRenaming(false);
  };

  const onVersionAdded = (updates) => {
    onFileUpdated({ ...file, ...updates });
  };

  return (
    <div className="fdd-panel">
      {/* Header */}
      <div className="fdd-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1, minWidth: 0 }}>
          <div style={{ color, flexShrink: 0 }}><Icon size={18} /></div>
          {renaming ? (
            <input
              className="fdd-rename-input"
              value={renameVal}
              onChange={e => setRenameVal(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') submitRename(); if (e.key === 'Escape') setRenaming(false); }}
              onBlur={submitRename}
              autoFocus
            />
          ) : (
            <div className="fdd-title" title={file.name}>{file.name}</div>
          )}
        </div>
        <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
          <button className="ibtn" title="Rename" onClick={() => setRenaming(r => !r)}><IconEdit2 size={14} /></button>
          <a href={file.url} download={file.name} target="_blank" rel="noreferrer" className="ibtn" title="Download">
            <IconDownload size={14} />
          </a>
          <button className="ibtn" onClick={onClose}><X /></button>
        </div>
      </div>

      {/* Tabs */}
      <div className="fdd-tabs">
        <button className={`fdd-tab${tab === 'preview' ? ' active' : ''}`} onClick={() => setTab('preview')}>Preview</button>
        <button className={`fdd-tab${tab === 'versions' ? ' active' : ''}`} onClick={() => setTab('versions')}>
          <IconHistory size={12} /> Versions
        </button>
        <button className={`fdd-tab${tab === 'info' ? ' active' : ''}`} onClick={() => setTab('info')}>Info</button>
      </div>

      {/* Content */}
      <div className="fdd-content">
        {tab === 'preview' && <FilePreview file={file} />}

        {tab === 'versions' && (
          <div>
            <VersionsPanel fileId={file.id} allMembers={allMembers} />
            <div style={{ padding: '0 12px 12px' }}>
              <div style={{ fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '.07em', color: 'var(--text3)', marginBottom: 8 }}>
                Replace with new version
              </div>
              <ReplaceFile file={file} userId={currentUserId} onVersionAdded={onVersionAdded} />
            </div>
          </div>
        )}

        {tab === 'info' && (
          <div className="fdd-info">
            <div className="fdd-info-row"><span>Type</span><span>{label}</span></div>
            <div className="fdd-info-row"><span>Size</span><span>{fmtSize(file.size)}</span></div>
            <div className="fdd-info-row"><span>Uploaded by</span><span>{uploader?.full_name || '—'}</span></div>
            <div className="fdd-info-row"><span>Uploaded</span><span>{fmtDate(file.created_at)}</span></div>
            <div className="fdd-info-row"><span>Modified</span><span>{fmtDate(file.updated_at)}</span></div>
            <div className="fdd-info-row"><span>Versions</span><span>{(file.file_versions?.length ?? 0) + 1}</span></div>

            {linkedEntities.length > 0 && (
              <div style={{ marginTop: 16 }}>
                <div style={{ fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '.07em', color: 'var(--text3)', marginBottom: 8 }}>
                  Linked to
                </div>
                {linkedEntities.map(l => (
                  <div key={l.id} className="fdd-link-chip">
                    <span style={{ textTransform: 'capitalize' }}>{l.entity_type}</span>
                  </div>
                ))}
              </div>
            )}

            <div style={{ marginTop: 20 }}>
              <button
                className="btn btn-ghost"
                style={{ color: 'var(--red)', borderColor: 'var(--red)', fontSize: 12 }}
                onClick={() => { onDelete(file); }}
              >
                Delete file
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
