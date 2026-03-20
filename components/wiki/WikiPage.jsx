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

const ICONS = ['📄','📝','📋','📚','🚀','💡','🔧','⚙️','🎯','✅','🔍','💼','📊','🗒️','🌟','⚖️','🔄','🎉','📖','🏗️'];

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

/* ─── Linked items panel ─── */
function LinkedItems({ page, workspaceId, tickets, onClose }) {
  const [links, setLinks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [ticketSearch, setTicketSearch] = useState('');

  useEffect(() => {
    supabase
      .from('wiki_links')
      .select('*')
      .eq('page_id', page.id)
      .then(({ data }) => { setLinks(data ?? []); setLoading(false); });
  }, [page.id]);

  const addLink = async (entityType, entityId) => {
    const { data } = await supabase.from('wiki_links').insert({
      page_id: page.id,
      workspace_id: workspaceId,
      entity_type: entityType,
      entity_id: entityId,
    }).select().single();
    if (data) setLinks(prev => [...prev, data]);
    setAdding(false);
  };

  const removeLink = async (linkId) => {
    await supabase.from('wiki_links').delete().eq('id', linkId);
    setLinks(prev => prev.filter(l => l.id !== linkId));
  };

  const linkedTicketIds = new Set(links.filter(l => l.entity_type === 'ticket').map(l => l.entity_id));
  const linkedTickets = tickets?.filter(t => linkedTicketIds.has(t.id)) || [];
  const filteredTickets = tickets?.filter(t =>
    !linkedTicketIds.has(t.id) &&
    t.title?.toLowerCase().includes(ticketSearch.toLowerCase())
  ).slice(0, 8) || [];

  return (
    <div className="wiki-links-panel">
      <div className="wiki-links-hd">
        <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
          <IconLink2 size={13} /> <span style={{ fontWeight: 600, fontSize: 13 }}>Linked Items</span>
        </div>
        <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
          <button className="wiki-nav-act" onClick={() => setAdding(v => !v)}>
            <IconPlus2 size={12} />
          </button>
          <button className="ibtn" onClick={onClose}><X /></button>
        </div>
      </div>

      <div className="wiki-links-body">
        {loading && <div style={{ fontSize: 12, color: 'var(--text3)', padding: 12 }}>Loading…</div>}

        {linkedTickets.length > 0 && (
          <div className="wiki-links-section">
            <div className="wiki-links-sec-label">Tasks</div>
            {linkedTickets.map(t => (
              <div key={t.id} className="wiki-links-row">
                <span className="wiki-links-row-icon">🎫</span>
                <span className="wiki-links-row-title">{t.title}</span>
                <button
                  className="wiki-links-remove"
                  onClick={() => removeLink(links.find(l => l.entity_id === t.id)?.id)}
                >
                  <X />
                </button>
              </div>
            ))}
          </div>
        )}

        {links.length === 0 && !loading && !adding && (
          <div className="wiki-links-empty">
            No linked items yet.
            <button className="wiki-links-add-btn" onClick={() => setAdding(true)}>
              Link a task
            </button>
          </div>
        )}

        {/* Add ticket search */}
        {adding && (
          <div className="wiki-links-add">
            <div className="wiki-links-sec-label">Link a task</div>
            <input
              className="finput"
              placeholder="Search tasks…"
              value={ticketSearch}
              onChange={e => setTicketSearch(e.target.value)}
              autoFocus
            />
            <div className="wiki-links-results">
              {filteredTickets.map(t => (
                <button
                  key={t.id}
                  className="wiki-links-result-row"
                  onClick={() => addLink('ticket', t.id)}
                >
                  <span>🎫</span>
                  <span>{t.title}</span>
                </button>
              ))}
              {filteredTickets.length === 0 && (
                <div style={{ fontSize: 12, color: 'var(--text3)', padding: '8px 0' }}>
                  {ticketSearch ? 'No matching tasks' : 'No tasks available'}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/* ─── Icon picker ─── */
function IconPicker({ current, onChange, onClose }) {
  return (
    <>
      <div className="wiki-ctx-backdrop" onClick={onClose} />
      <div className="wiki-icon-picker">
        {ICONS.map(ic => (
          <button
            key={ic}
            className={`wiki-icon-opt${current === ic ? ' selected' : ''}`}
            onClick={() => { onChange(ic); onClose(); }}
          >
            {ic}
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

  const restoreVersion = async (version) => {
    if (!confirm('Restore this version? Current content will become a new version.')) return;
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
    <div className="wiki-page-wrap">
      {/* ── Toolbar ── */}
      <div className="wiki-page-toolbar">
        {/* Breadcrumb */}
        <div className="wiki-breadcrumb">
          <button className="wiki-bc-btn" onClick={onGoHome}>Wiki</button>
          {breadcrumb.map(p => (
            <span key={p.id} className="wiki-bc-seg">
              <span className="wiki-bc-sep">/</span>
              <span className="wiki-bc-btn">{p.icon} {p.title || 'Untitled'}</span>
            </span>
          ))}
          <span className="wiki-bc-seg">
            <span className="wiki-bc-sep">/</span>
            <span className="wiki-bc-current">{page.icon} {page.title || 'Untitled'}</span>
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
                {page.icon || '📄'}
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
  );
}
