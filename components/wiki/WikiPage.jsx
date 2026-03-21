'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import WikiEditor, { WikiReadOnly, newBlock } from './WikiEditor';
import CommentsPanel from './CommentsPanel';
import {
  X, IconHistory, IconComment, IconStar, IconStarFilled, IconArchive,
  IconLink2, IconMoreHoriz, IconPlus2, IconEye, IconTemplate, IconBook,
} from '@/components/icons';
import Avatar from '@/components/Avatar';
import WikiPageIcon, { WIKI_ICON_OPTIONS } from './WikiPageIcon';

function fmtDate(ts) {
  if (!ts) return '';
  return new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

/* ─── Visibility badge ─── */
function VisBadge({ visibility, onChange }) {
  const opts = [
    { value: 'workspace', label: 'Workspace', desc: 'All workspace members' },
    { value: 'team',      label: 'Team only', desc: 'Team members only' },
    { value: 'private',   label: 'Private',   desc: 'Only you' },
  ];
  const current = opts.find(o => o.value === visibility) || opts[0];
  const [open, setOpen] = useState(false);
  return (
    <div style={{ position: 'relative' }}>
      <button className="wiki-vis-btn" onClick={() => setOpen(v => !v)}>
        {current.label}
      </button>
      {open && (
        <>
          <div className="wiki-ctx-backdrop" onClick={() => setOpen(false)} />
          <div className="wiki-ctx-menu" style={{ top: '100%', right: 0, left: 'auto', minWidth: 180 }}>
            {opts.map(o => (
              <button
                key={o.value}
                className={o.value === visibility ? 'active-item' : ''}
                onClick={() => { onChange(o.value); setOpen(false); }}
                style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 2, padding: '8px 12px' }}
              >
                <span style={{ fontWeight: 600, fontSize: 12 }}>{o.label}</span>
                <span style={{ fontSize: 11, color: 'var(--text3)', fontWeight: 400 }}>{o.desc}</span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/* ─── Version history panel ─── */
function VersionHistory({ pageId, onRestore, onClose, allMembers }) {
  const [versions, setVersions] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase
      .from('wiki_versions')
      .select('*')
      .eq('page_id', pageId)
      .order('created_at', { ascending: false })
      .limit(20)
      .then(({ data }) => { setVersions(data ?? []); setLoading(false); });
  }, [pageId]);

  return (
    <div className="wiki-hist-panel">
      <div className="wiki-hist-hd">
        <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
          <IconHistory size={13} /> <span style={{ fontWeight: 600, fontSize: 13 }}>History</span>
        </div>
        <button className="ibtn" onClick={onClose}><X /></button>
      </div>
      <div className="wiki-hist-list">
        {loading && <div className="wiki-hist-loading">Loading…</div>}
        {!loading && versions.length === 0 && <div className="wiki-hist-empty">No history yet</div>}
        {versions.map((v, i) => {
          const editor = allMembers?.find(m => m.user_id === v.edited_by);
          return (
            <div key={v.id} className="wiki-hist-row">
              <Avatar
                name={editor?.full_name || '?'}
                color={editor?.settings?.avatarColor || '#3b82f6'}
                size={22}
              />
              <div className="wiki-hist-info">
                <div className="wiki-hist-title">{v.title || 'Untitled'}</div>
                <div className="wiki-hist-meta">
                  {editor?.full_name || 'Unknown'} · {fmtDate(v.created_at)}
                </div>
              </div>
              {i > 0 && (
                <button
                  className="btn btn-ghost"
                  style={{ fontSize: 11, padding: '3px 8px' }}
                  onClick={() => onRestore(v)}
                >
                  Restore
                </button>
              )}
              {i === 0 && <span style={{ fontSize: 11, color: 'var(--accent)', fontWeight: 600 }}>Current</span>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ─── Link type metadata ─── */
const LINK_TABS = [
  { key: 'ticket',  label: 'Tasks',   icon: (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18"/><path d="M9 21V9"/>
    </svg>
  )},
  { key: 'todo',    label: 'My Tasks', icon: (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>
    </svg>
  )},
  { key: 'file',    label: 'Files',    icon: (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/>
    </svg>
  )},
  { key: 'journal', label: 'Journal',  icon: (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>
    </svg>
  )},
  { key: 'url',     label: 'URL',      icon: (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>
    </svg>
  )},
  { key: 'upload',  label: 'Upload',   icon: (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>
    </svg>
  )},
];

/* ─── Linked items panel ─── */
function LinkedItems({ page, workspaceId, tickets, onClose }) {
  const [links, setLinks]     = useState([]);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding]   = useState(false);
  const [activeTab, setActiveTab] = useState('ticket');
  const [search, setSearch]   = useState('');
  const [urlInput, setUrlInput]     = useState('');
  const [urlLabel, setUrlLabel]     = useState('');
  const [items, setItems]     = useState([]); // fetched items for current tab
  const [itemsLoading, setItemsLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [linkError, setLinkError] = useState('');
  const fileInputRef = useRef(null);

  /* load existing links */
  useEffect(() => {
    supabase.from('wiki_links').select('*').eq('page_id', page.id)
      .then(({ data }) => { setLinks(data ?? []); setLoading(false); });
  }, [page.id]);

  /* fetch items whenever tab or search changes */
  useEffect(() => {
    if (!adding) return;
    if (activeTab === 'url' || activeTab === 'upload') { setItems([]); return; }
    setItemsLoading(true);
    const q = search.toLowerCase();

    if (activeTab === 'ticket') {
      const filtered = (tickets || []).filter(t =>
        !links.some(l => l.entity_type === 'ticket' && l.entity_id === t.id) &&
        t.title?.toLowerCase().includes(q)
      ).slice(0, 10);
      setItems(filtered.map(t => ({ id: t.id, title: t.title })));
      setItemsLoading(false);
      return;
    }

    const queries = {
      todo:    supabase.from('todos').select('id, text').eq('workspace_id', workspaceId).ilike('text', `%${q}%`).limit(10),
      file:    supabase.from('workspace_files').select('id, name').eq('workspace_id', workspaceId).ilike('name', `%${q}%`).limit(10),
      journal: supabase.from('journal_entries').select('id, title, date').eq('workspace_id', workspaceId).ilike('title', `%${q}%`).limit(10),
    };

    queries[activeTab]?.then(({ data }) => {
      const linked = new Set(links.filter(l => l.entity_type === activeTab).map(l => l.entity_id));
      const mapped = (data || [])
        .filter(item => !linked.has(item.id))
        .map(item => ({
          id: item.id,
          title: item.text || item.name || item.title || item.date || item.id,
        }));
      setItems(mapped);
      setItemsLoading(false);
    });
  }, [adding, activeTab, search, tickets, links, workspaceId]);

  const addLink = async (entityType, entityId, label = null) => {
    setLinkError('');

    // Build the link object we'll add to UI regardless of DB result
    const optimisticLink = {
      id: `temp_${Date.now()}`,
      page_id: page.id,
      workspace_id: workspaceId,
      entity_type: entityType,
      entity_id: String(entityId).slice(0, 2000),
      metadata: label ? { label } : null,
      created_at: new Date().toISOString(),
    };

    // Add to UI immediately (optimistic)
    setLinks(prev => [...prev, optimisticLink]);
    setAdding(false);
    setSearch('');
    setUrlInput('');
    setUrlLabel('');

    // Persist to DB — no metadata column (store label in entity_id for urls/uploads)
    const { data, error } = await supabase.from('wiki_links').insert({
      page_id: page.id,
      workspace_id: workspaceId,
      entity_type: entityType,
      entity_id: String(entityId).slice(0, 2000),
    }).select().single();

    if (error) {
      const isUuidErr = error.message?.includes('uuid');
      setLinkError(isUuidErr
        ? 'Column type mismatch — run this SQL in Supabase to fix:'
        : `Save failed: ${error.message}`);
      // Keep the optimistic entry visible so user isn't confused
    } else if (data) {
      // Replace temp id with real DB id
      setLinks(prev => prev.map(l => l.id === optimisticLink.id ? data : l));
    }
  };

  const addUrl = () => {
    if (!urlInput.trim()) return;
    let url = urlInput.trim();
    if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
    const label = urlLabel.trim() || url;
    addLink('url', url, label);
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setLinkError('');
    try {
      const path = `wiki-links/${workspaceId}/${page.id}/${Date.now()}_${file.name}`;
      const { error: upErr } = await supabase.storage
        .from('workspace-files')
        .upload(path, file, { upsert: false });
      if (upErr) {
        // Storage bucket may not exist — link by name only
        await addLink('upload', `local://${file.name}`, file.name);
      } else {
        const { data: { publicUrl } } = supabase.storage.from('workspace-files').getPublicUrl(path);
        await addLink('upload', publicUrl, file.name);
      }
    } catch (err) {
      setLinkError(`Upload failed: ${err.message}`);
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const removeLink = async (linkId) => {
    setLinks(prev => prev.filter(l => l.id !== linkId));
    if (!String(linkId).startsWith('temp_')) {
      await supabase.from('wiki_links').delete().eq('id', linkId);
    }
  };

  /* render a single linked item row */
  const renderLink = (link) => {
    const tab = LINK_TABS.find(t => t.key === link.entity_type);
    let title = link.entity_id;
    let href = null;

    if (link.entity_type === 'ticket') {
      title = tickets?.find(t => t.id === link.entity_id)?.title || link.entity_id;
    } else if (link.entity_type === 'url') {
      title = link.metadata?.label || link.entity_id;
      href = link.entity_id;
    } else if (link.entity_type === 'upload') {
      // label stored in optimistic metadata, or derive from entity_id path/filename
      const raw = link.entity_id || '';
      title = link.metadata?.label || raw.replace('local://', '').split('/').pop() || raw;
      href = raw.startsWith('local://') ? null : raw;
    }

    return (
      <div key={link.id} className="wiki-links-row">
        <span className="wiki-links-row-icon" style={{ color: 'var(--text3)' }}>{tab?.icon}</span>
        {href
          ? <a href={href} target="_blank" rel="noopener noreferrer" className="wiki-links-row-title" style={{ color: 'var(--accent)', textDecoration: 'underline' }}>{title}</a>
          : <span className="wiki-links-row-title">{title}</span>
        }
        <button className="wiki-links-remove" onClick={() => removeLink(link.id)}>
          <X />
        </button>
      </div>
    );
  };

  /* group links by type for display */
  const linksByType = LINK_TABS.map(tab => ({
    ...tab,
    items: links.filter(l => l.entity_type === tab.key),
  })).filter(g => g.items.length > 0);

  return (
    <div className="wiki-links-panel">
      <div className="wiki-links-hd">
        <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
          <IconLink2 size={13} /> <span style={{ fontWeight: 600, fontSize: 13 }}>Linked Items</span>
        </div>
        <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
          <button className="wiki-nav-act" title="Add link" onClick={() => { setAdding(v => !v); setSearch(''); }}>
            <IconPlus2 size={12} />
          </button>
          <button className="ibtn" onClick={onClose}><X /></button>
        </div>
      </div>

      <div className="wiki-links-body">
        {loading && <div style={{ fontSize: 12, color: 'var(--text3)', padding: 12 }}>Loading…</div>}

        {linkError && (
          <div style={{ margin: '8px 14px', padding: '8px 10px', background: 'var(--red-bg)', borderRadius: 7, fontSize: 11, color: 'var(--red)', lineHeight: 1.5 }}>
            ⚠ {linkError}
            <div style={{ marginTop: 4, fontWeight: 600 }}>Run this SQL in Supabase SQL Editor:</div>
            <code style={{ fontSize: 10, fontFamily: 'var(--mono)', display: 'block', marginTop: 4, wordBreak: 'break-all', whiteSpace: 'pre-wrap' }}>
              {`ALTER TABLE wiki_links ALTER COLUMN entity_id TYPE text USING entity_id::text;\nALTER TABLE wiki_links ADD COLUMN IF NOT EXISTS metadata jsonb;\nNOTIFY pgrst, 'reload schema';`}
            </code>
          </div>
        )}

        {/* Existing links grouped by type */}
        {!loading && linksByType.map(group => (
          <div key={group.key} className="wiki-links-section">
            <div className="wiki-links-sec-label" style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
              {group.icon} {group.label}
            </div>
            {group.items.map(renderLink)}
          </div>
        ))}

        {links.length === 0 && !loading && !adding && (
          <div className="wiki-links-empty">
            <span>No linked items yet.</span>
            <button className="wiki-links-add-btn" onClick={() => setAdding(true)}>Add a link</button>
          </div>
        )}

        {/* Add link panel */}
        {adding && (
          <div className="wiki-links-add">
            {/* Type tabs */}
            <div className="wl-tabs">
              {LINK_TABS.map(tab => (
                <button
                  key={tab.key}
                  className={`wl-tab${activeTab === tab.key ? ' active' : ''}`}
                  onClick={() => { setActiveTab(tab.key); setSearch(''); setItems([]); }}
                >
                  {tab.icon} {tab.label}
                </button>
              ))}
            </div>

            {/* URL tab */}
            {activeTab === 'url' ? (
              <div style={{ padding: '8px 0', display: 'flex', flexDirection: 'column', gap: 6 }}>
                <input
                  className="finput"
                  placeholder="https://example.com"
                  value={urlInput}
                  onChange={e => setUrlInput(e.target.value)}
                  autoFocus
                  onKeyDown={e => e.key === 'Enter' && addUrl()}
                />
                <input
                  className="finput"
                  placeholder="Label (optional)"
                  value={urlLabel}
                  onChange={e => setUrlLabel(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && addUrl()}
                />
                <button
                  className="btn btn-primary"
                  style={{ fontSize: 12, padding: '5px 12px', alignSelf: 'flex-start' }}
                  onClick={addUrl}
                  disabled={!urlInput.trim()}
                >
                  Add link
                </button>
              </div>
            ) : activeTab === 'upload' ? (
              <div style={{ padding: '8px 0', display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ fontSize: 12, color: 'var(--text3)', lineHeight: 1.5 }}>
                  Pick a file from your computer to attach to this page.
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  style={{ display: 'none' }}
                  onChange={handleFileUpload}
                />
                <button
                  className="btn"
                  style={{ fontSize: 12, padding: '7px 14px', display: 'flex', alignItems: 'center', gap: 6, alignSelf: 'flex-start' }}
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploading}
                >
                  {LINK_TABS.find(t => t.key === 'upload')?.icon}
                  {uploading ? 'Uploading…' : 'Choose file…'}
                </button>
              </div>
            ) : (
              <div style={{ padding: '8px 0' }}>
                <input
                  className="finput"
                  placeholder={`Search ${LINK_TABS.find(t => t.key === activeTab)?.label?.toLowerCase()}…`}
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  autoFocus
                />
                <div className="wiki-links-results" style={{ marginTop: 6 }}>
                  {itemsLoading && <div style={{ fontSize: 12, color: 'var(--text3)', padding: '8px 10px' }}>Searching…</div>}
                  {!itemsLoading && items.map(item => (
                    <button
                      key={item.id}
                      className="wiki-links-result-row"
                      onClick={() => addLink(activeTab, item.id)}
                    >
                      {LINK_TABS.find(t => t.key === activeTab)?.icon}
                      <span>{item.title}</span>
                    </button>
                  ))}
                  {!itemsLoading && items.length === 0 && (
                    <div style={{ fontSize: 12, color: 'var(--text3)', padding: '8px 10px' }}>
                      {search ? 'No results found' : 'No items available'}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/* ─── In-app confirm modal ─── */
function ConfirmModal({ title, message, confirmLabel = 'Confirm', danger = true, onConfirm, onCancel }) {
  return (
    <div className="wiki-confirm-overlay" onClick={e => e.target === e.currentTarget && onCancel()}>
      <div className="wiki-confirm-box">
        <div className="wiki-confirm-box-icon" style={danger ? {} : { background: 'var(--accent-bg)', color: 'var(--accent)' }}>
          {danger ? (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>
              <path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>
            </svg>
          ) : (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 12a9 9 0 0 1 9-9 9 9 0 0 1 6.3 2.6L21 8"/><path d="M21 3v5h-5"/>
              <path d="M21 12a9 9 0 0 1-9 9 9 9 0 0 1-6.3-2.6L3 16"/><path d="M3 21v-5h5"/>
            </svg>
          )}
        </div>
        <h3>{title}</h3>
        <p>{message}</p>
        <div className="wiki-confirm-acts">
          <button className="wiki-confirm-cancel" onClick={onCancel}>Cancel</button>
          <button className={danger ? 'wiki-confirm-danger' : 'wiki-confirm-danger'} style={danger ? {} : { background: 'var(--accent)', borderColor: 'var(--accent)' }} onClick={onConfirm}>{confirmLabel}</button>
        </div>
      </div>
    </div>
  );
}

/* ─── Icon picker ─── */
function IconPicker({ current, onChange, onClose }) {
  return (
    <>
      <div className="wiki-ctx-backdrop" onClick={onClose} />
      <div className="wiki-icon-picker" style={{ width: 240, gap: 6 }}>
        {WIKI_ICON_OPTIONS.map(opt => (
          <button
            key={opt.key}
            className={`wiki-icon-opt${current === opt.key ? ' selected' : ''}`}
            title={opt.label}
            onClick={() => { onChange(opt.key); onClose(); }}
            style={{ width: 36, height: 36, flexDirection: 'column', gap: 2 }}
          >
            <WikiPageIcon icon={opt.key} size={18} />
          </button>
        ))}
      </div>
    </>
  );
}

/* ─── Main WikiPage ─── */
export default function WikiPage({
  page: initialPage,
  allPages,
  workspace,
  currentUserId,
  allMembers,
  tickets,
  onPageUpdated,
  onArchive,
  onNewChild,
  onGoHome,
}) {
  const [page, setPage] = useState(initialPage);
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(initialPage?.title || '');
  const [content, setContent] = useState(initialPage?.content || { blocks: [] });
  const [saveState, setSaveState] = useState('saved'); // 'saved' | 'saving' | 'error'
  const [showComments, setShowComments] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [showLinks, setShowLinks] = useState(false);
  const [showIconPicker, setShowIconPicker] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [isFav, setIsFav] = useState(false);
  const [backlinks, setBacklinks] = useState([]);
  const [confirmModal, setConfirmModal] = useState(null);

  const saveTimer = useRef(null);
  const versionTimer = useRef(null);
  const lastSavedContent = useRef(initialPage?.content);
  const wsId = workspace?.id;

  // Sync page prop changes
  useEffect(() => {
    setPage(initialPage);
    setTitle(initialPage?.title || '');
    setContent(initialPage?.content || { blocks: [] });
    lastSavedContent.current = initialPage?.content;
    setSaveState('saved');
  }, [initialPage?.id]);

  // Track recent view
  useEffect(() => {
    if (!page?.id || !currentUserId || !wsId) return;
    supabase.from('wiki_recent').upsert({
      page_id: page.id, user_id: currentUserId, workspace_id: wsId, viewed_at: new Date().toISOString(),
    }, { onConflict: 'page_id,user_id' });
  }, [page?.id, currentUserId, wsId]);

  // Load favorite status
  useEffect(() => {
    if (!page?.id || !currentUserId) return;
    supabase.from('wiki_favorites')
      .select('id').eq('page_id', page.id).eq('user_id', currentUserId).maybeSingle()
      .then(({ data }) => setIsFav(!!data));
  }, [page?.id, currentUserId]);

  // Load backlinks (other pages that reference this page)
  useEffect(() => {
    if (!page?.id) return;
    supabase.from('wiki_links')
      .select('page_id')
      .eq('entity_type', 'page')
      .eq('entity_id', page.id)
      .then(({ data }) => {
        if (data?.length) {
          const ids = data.map(l => l.page_id);
          const linked = allPages?.filter(p => ids.includes(p.id)) || [];
          setBacklinks(linked);
        }
      });
  }, [page?.id, allPages]);

  const savePage = useCallback(async (newTitle, newContent) => {
    if (!page?.id) return;
    setSaveState('saving');
    const contentText = (newContent?.blocks || [])
      .map(b => b.html?.replace(/<[^>]*>/g, '') || '')
      .join(' ')
      .trim();

    const { data, error } = await supabase
      .from('wiki_pages')
      .update({
        title: newTitle,
        content: newContent,
        content_text: contentText,
        updated_by: currentUserId,
        updated_at: new Date().toISOString(),
      })
      .eq('id', page.id)
      .select()
      .single();

    if (error) { setSaveState('error'); return; }
    setSaveState('saved');
    if (data) {
      setPage(data);
      onPageUpdated?.(data);
    }
  }, [page?.id, currentUserId, onPageUpdated]);

  const saveVersion = useCallback(async (currentTitle, currentContent) => {
    if (!page?.id) return;
    // Get current version count
    const { count } = await supabase
      .from('wiki_versions')
      .select('id', { count: 'exact', head: true })
      .eq('page_id', page.id);

    await supabase.from('wiki_versions').insert({
      page_id: page.id,
      content: currentContent,
      content_text: (currentContent?.blocks || []).map(b => b.html?.replace(/<[^>]*>/g, '') || '').join(' '),
      title: currentTitle,
      edited_by: currentUserId,
      version_num: (count || 0) + 1,
    });
  }, [page?.id, currentUserId]);

  const handleTitleChange = (newTitle) => {
    setTitle(newTitle);
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      savePage(newTitle, content);
      // Save version every ~2min of edits
      clearTimeout(versionTimer.current);
      versionTimer.current = setTimeout(() => saveVersion(newTitle, content), 120000);
    }, 1000);
  };

  const handleContentChange = (newContent) => {
    setContent(newContent);
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => savePage(title, newContent), 800);
  };

  const toggleFav = async () => {
    if (isFav) {
      await supabase.from('wiki_favorites').delete().eq('page_id', page.id).eq('user_id', currentUserId);
      setIsFav(false);
    } else {
      await supabase.from('wiki_favorites').insert({ page_id: page.id, user_id: currentUserId, workspace_id: wsId });
      setIsFav(true);
    }
  };

  const handleVisibilityChange = async (visibility) => {
    const { data } = await supabase.from('wiki_pages').update({ visibility }).eq('id', page.id).select().single();
    if (data) { setPage(data); onPageUpdated?.(data); }
  };

  const handleIconChange = async (icon) => {
    const { data } = await supabase.from('wiki_pages').update({ icon }).eq('id', page.id).select().single();
    if (data) { setPage(data); onPageUpdated?.(data); }
  };

  const restoreVersion = (version) => {
    setConfirmModal({
      title: 'Restore this version?',
      message: 'Current content will be saved as a new version before restoring.',
      confirmLabel: 'Restore',
      danger: false,
      onConfirm: async () => {
        setConfirmModal(null);
        await saveVersion(title, content);
        const { data } = await supabase.from('wiki_pages').update({
          content: version.content,
          content_text: version.content_text,
          title: version.title,
          updated_by: currentUserId,
          updated_at: new Date().toISOString(),
        }).eq('id', page.id).select().single();
        if (data) {
          setPage(data);
          setTitle(data.title);
          setContent(data.content);
          onPageUpdated?.(data);
          setShowHistory(false);
        }
      },
    });
  };

  const author = allMembers?.find(m => m.user_id === page?.created_by);
  const updater = allMembers?.find(m => m.user_id === page?.updated_by);
  const breadcrumb = [];
  let cur = allPages?.find(p => p.id === page?.parent_id);
  while (cur) {
    breadcrumb.unshift(cur);
    cur = allPages?.find(p => p.id === cur.parent_id);
  }

  if (!page) return null;

  return (
    <>
    <div className="wiki-page-wrap">
      {/* ── Toolbar ── */}
      <div className="wiki-page-toolbar">
        {/* Breadcrumb */}
        <div className="wiki-breadcrumb">
          <button className="wiki-bc-btn" onClick={onGoHome}>Wiki</button>
          {breadcrumb.map(p => (
            <span key={p.id} className="wiki-bc-seg">
              <span className="wiki-bc-sep">/</span>
              <span className="wiki-bc-btn" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <WikiPageIcon icon={p.icon} size={12} />
                {p.title || 'Untitled'}
              </span>
            </span>
          ))}
          <span className="wiki-bc-seg">
            <span className="wiki-bc-sep">/</span>
            <span className="wiki-bc-current" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <WikiPageIcon icon={page.icon} size={12} />
              {page.title || 'Untitled'}
            </span>
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginLeft: 'auto' }}>
          {/* Save state */}
          <span className="wiki-save-state" data-state={saveState}>
            {saveState === 'saving' ? 'Saving…' : saveState === 'error' ? 'Error saving' : 'Saved'}
          </span>

          <VisBadge visibility={page.visibility || 'workspace'} onChange={handleVisibilityChange} />

          <button
            className={`ibtn wiki-toolbar-btn${isFav ? ' fav-on' : ''}`}
            title={isFav ? 'Remove from favorites' : 'Add to favorites'}
            onClick={toggleFav}
          >
            {isFav ? <IconStarFilled size={13} style={{ color: '#f59e0b' }} /> : <IconStar size={13} />}
          </button>

          <button
            className={`ibtn wiki-toolbar-btn${showComments ? ' active' : ''}`}
            title="Comments"
            onClick={() => { setShowComments(v => !v); setShowHistory(false); setShowLinks(false); }}
          >
            <IconComment size={13} />
          </button>

          <button
            className={`ibtn wiki-toolbar-btn${showHistory ? ' active' : ''}`}
            title="Page history"
            onClick={() => { setShowHistory(v => !v); setShowComments(false); setShowLinks(false); }}
          >
            <IconHistory size={13} />
          </button>

          <button
            className={`ibtn wiki-toolbar-btn${showLinks ? ' active' : ''}`}
            title="Linked items"
            onClick={() => { setShowLinks(v => !v); setShowComments(false); setShowHistory(false); }}
          >
            <IconLink2 size={13} />
          </button>

          <button
            className="ibtn wiki-toolbar-btn"
            title="New sub-page"
            onClick={() => onNewChild?.(page.id)}
          >
            <IconPlus2 size={13} />
          </button>

          {/* More menu */}
          <div style={{ position: 'relative' }}>
            <button className="ibtn wiki-toolbar-btn" onClick={() => setShowMoreMenu(v => !v)}>
              <IconMoreHoriz size={13} />
            </button>
            {showMoreMenu && (
              <>
                <div className="wiki-ctx-backdrop" onClick={() => setShowMoreMenu(false)} />
                <div className="wiki-ctx-menu" style={{ right: 0, left: 'auto' }}>
                  <button onClick={() => { onArchive?.(page); setShowMoreMenu(false); }}>
                    <IconArchive size={11} /> Archive page
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* ── Content area ── */}
      <div className="wiki-page-body">
        <div className="wiki-page-content">
          {/* Page header */}
          <div className="wiki-page-header">
            <div className="wiki-page-icon-wrap">
              <button
                className="wiki-page-icon-btn"
                onClick={() => setShowIconPicker(v => !v)}
                title="Change icon"
              >
                <WikiPageIcon icon={page.icon || 'doc'} size={40} />
              </button>
              {showIconPicker && (
                <IconPicker
                  current={page.icon}
                  onChange={handleIconChange}
                  onClose={() => setShowIconPicker(false)}
                />
              )}
            </div>

            <input
              className="wiki-page-title-input"
              placeholder="Untitled"
              dir="ltr"
              value={title}
              onChange={e => handleTitleChange(e.target.value)}
            />

            {/* Page meta */}
            <div className="wiki-page-meta">
              {author && (
                <span className="wiki-page-meta-item">
                  <Avatar name={author.full_name} color={author.settings?.avatarColor || '#3b82f6'} size={16} />
                  {author.full_name}
                </span>
              )}
              {page.updated_at && (
                <span className="wiki-page-meta-item">
                  Updated {fmtDate(page.updated_at)}
                </span>
              )}
            </div>
          </div>

          {/* Editor */}
          <WikiEditor
            value={content}
            onChange={handleContentChange}
            readOnly={false}
          />

          {/* Backlinks */}
          {backlinks.length > 0 && (
            <div className="wiki-backlinks">
              <div className="wiki-backlinks-label">Referenced by</div>
              {backlinks.map(p => (
                <span key={p.id} className="wiki-backlink-chip">
                  {p.icon} {p.title || 'Untitled'}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* ── Side panels ── */}
        {showComments && (
          <CommentsPanel
            page={page}
            currentUserId={currentUserId}
            allMembers={allMembers}
            onClose={() => setShowComments(false)}
          />
        )}
        {showHistory && (
          <VersionHistory
            pageId={page.id}
            onRestore={restoreVersion}
            onClose={() => setShowHistory(false)}
            allMembers={allMembers}
          />
        )}
        {showLinks && (
          <LinkedItems
            page={page}
            workspaceId={wsId}
            tickets={tickets}
            onClose={() => setShowLinks(false)}
          />
        )}
      </div>
    </div>

    {confirmModal && (
      <ConfirmModal
        title={confirmModal.title}
        message={confirmModal.message}
        confirmLabel={confirmModal.confirmLabel}
        danger={confirmModal.danger !== false}
        onConfirm={confirmModal.onConfirm}
        onCancel={() => setConfirmModal(null)}
      />
    )}
    </>
  );
}
