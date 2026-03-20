'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import { Plus, Trash, IconJournal } from '@/components/icons';
import Lightbox from '@/components/Lightbox';

const fmtFull  = (d) => {
  const dt = new Date(d);
  const date = dt.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
  const time = dt.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
  return `${date} · ${time}`;
};
const fmtShort = (d) => new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const isToday  = (d) => new Date(d).toDateString() === new Date().toDateString();
const isYest   = (d) => { const y = new Date(); y.setDate(y.getDate() - 1); return new Date(d).toDateString() === y.toDateString(); };
const relDate  = (d) => isToday(d) ? 'Today' : isYest(d) ? 'Yesterday' : fmtShort(d);

// Only allow https:// URLs from our own Supabase storage
const SAFE_URL_RE = /^https:\/\/[a-z0-9-]+\.supabase\.co\/storage\/v1\/object\/public\//i;

function isSafeUrl(url) {
  try { return SAFE_URL_RE.test(url); } catch { return false; }
}

function extractMarkdownImages(text = '') {
  const urls = [];
  const re   = /!\[[^\]]*\]\((https?:\/\/[^)]{1,2000})\)/g;
  let m;
  while ((m = re.exec(text)) !== null) {
    if (isSafeUrl(m[1])) urls.push(m[1]);
  }
  return urls;
}

function stripMarkdownImages(text = '') {
  return text.replace(/!\[[^\]]*\]\((https?:\/\/[^)]{1,2000})\)/g, '').replace(/\n{3,}/g, '\n\n').trim();
}

const ALLOWED_MIME = new Set([
  'image/png', 'image/jpeg', 'image/jpg', 'image/gif', 'image/webp', 'application/pdf',
]);
const MAX_MB = 10;

export default function JournalView({ user, workspaceId }) {
  const [entries, setEntries]       = useState([]);
  const [active, setActive]         = useState(null);
  const [editorText, setEditorText] = useState('');
  const [editorAtts, setEditorAtts] = useState([]);
  const [saveState, setSaveState]   = useState('saved');
  const [loading, setLoading]       = useState(true);
  const [mobileView, setMobileView] = useState('list');
  const [search, setSearch]         = useState('');
  const [lightbox, setLightbox]     = useState(null);
  const [ctxMenu, setCtxMenu]       = useState(null);
  const [uploading, setUploading]   = useState(false);

  // Panel visibility
  const [listOpen, setListOpen]         = useState(true);
  const [attPanelOpen, setAttPanelOpen] = useState(true);

  const saveTimer    = useRef(null);
  const textareaRef  = useRef(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    if (!user || !workspaceId) return;
    supabase
      .from('journal_entries')
      .select('*')
      .eq('user_id', user.id)
      .eq('workspace_id', workspaceId)
      .order('updated_at', { ascending: false })
      .then(({ data }) => {
        const rows = data ?? [];
        setEntries(rows);
        if (rows.length > 0) activateEntry(rows[0]);
        setLoading(false);
      });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, workspaceId]);

  function activateEntry(entry) {
    if (!entry) { setActive(null); setEditorText(''); setEditorAtts([]); return; }
    const mdImgUrls = extractMarkdownImages(entry.content || '');
    const cleanText = stripMarkdownImages(entry.content || '');
    const storedAtts = (entry.attachments || []).filter((a) => isSafeUrl(a.url));
    const mdAtts = mdImgUrls
      .filter((url) => !storedAtts.some((a) => a.url === url))
      .map((url) => ({ url, name: 'image', type: 'image/png' }));
    setActive(entry);
    setEditorText(cleanText);
    setEditorAtts([...storedAtts, ...mdAtts]);
  }

  const persist = useCallback(async (text, atts, entry) => {
    if (!entry) return;
    const { data } = await supabase
      .from('journal_entries')
      .update({ title: entry.title, content: text, attachments: atts, updated_at: new Date().toISOString() })
      .eq('id', entry.id)
      .select()
      .single();
    if (data) setEntries((p) => [data, ...p.filter((e) => e.id !== data.id)]);
    setSaveState('saved');
  }, []);

  const scheduleSave = (text, atts, entry) => {
    setSaveState('saving');
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => persist(text, atts, entry), 1200);
  };

  const updateTitle = (title) => {
    const updated = { ...active, title };
    setActive(updated);
    scheduleSave(editorText, editorAtts, updated);
  };

  const updateText = (text) => {
    setEditorText(text);
    scheduleSave(text, editorAtts, active);
  };

  const updateAtts = (atts) => {
    setEditorAtts(atts);
    scheduleSave(editorText, atts, active);
  };

  const newEntry = async () => {
    const { data, error } = await supabase
      .from('journal_entries')
      .insert({ user_id: user.id, workspace_id: workspaceId, title: '', content: '', attachments: [] })
      .select()
      .single();
    if (!error && data) {
      setEntries((p) => [data, ...p]);
      activateEntry(data);
      setMobileView('editor');
    }
  };

  const deleteEntry = async (id) => {
    await supabase.from('journal_entries').delete().eq('id', id);
    setEntries((p) => p.filter((e) => e.id !== id));
    if (active?.id === id) {
      const remaining = entries.filter((e) => e.id !== id);
      activateEntry(remaining[0] ?? null);
    }
    setMobileView('list');
  };

  const selectEntry = (e) => {
    if (active && saveState === 'saving') {
      clearTimeout(saveTimer.current);
      persist(editorText, editorAtts, active);
    }
    activateEntry(e);
    setMobileView('editor');
  };

  const uploadFiles = async (files) => {
    if (!files.length) return;
    setUploading(true);
    const newAtts = [];

    for (const file of files) {
      if (!ALLOWED_MIME.has(file.type)) continue;
      if (file.size > MAX_MB * 1024 * 1024) continue;
      const ext  = file.name.split('.').pop().toLowerCase().replace(/[^a-z0-9]/g, '');
      const path = `${user.id}/${Date.now()}_${Math.random().toString(36).slice(2)}.${ext}`;
      const { error: upErr } = await supabase.storage
        .from('attachments')
        .upload(path, file, { contentType: file.type });
      if (upErr) continue;
      const { data: { publicUrl } } = supabase.storage.from('attachments').getPublicUrl(path);
      if (!isSafeUrl(publicUrl)) continue;
      newAtts.push({ url: publicUrl, name: file.name, type: file.type });
    }

    if (newAtts.length) {
      const merged = [...editorAtts, ...newAtts];
      setEditorAtts(merged);
      scheduleSave(editorText, merged, active);
      // Open the panel when new files are added
      setAttPanelOpen(true);
    }
    setUploading(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleFileInput = (e) => {
    uploadFiles(Array.from(e.target.files));
    closeCtxMenu();
  };

  const openCtxMenu = (e) => {
    e.preventDefault();
    const menuW = 190, menuH = 260;
    const x = Math.min(e.clientX, window.innerWidth  - menuW - 8);
    const y = Math.min(e.clientY, window.innerHeight - menuH - 8);
    setCtxMenu({ x, y });
  };
  const closeCtxMenu = () => setCtxMenu(null);

  const insertAtCursor = (before, after = '') => {
    const ta = textareaRef.current;
    if (!ta) return;
    const start = ta.selectionStart;
    const end   = ta.selectionEnd;
    const sel   = ta.value.slice(start, end);
    const newVal = ta.value.slice(0, start) + before + sel + after + ta.value.slice(end);
    updateText(newVal);
    requestAnimationFrame(() => {
      ta.selectionStart = start + before.length + sel.length + after.length;
      ta.selectionEnd   = ta.selectionStart;
      ta.focus();
    });
  };

  useEffect(() => {
    if (!ctxMenu) return;
    const dismiss = () => setCtxMenu(null);
    window.addEventListener('click', dismiss);
    window.addEventListener('scroll', dismiss, true);
    return () => {
      window.removeEventListener('click', dismiss);
      window.removeEventListener('scroll', dismiss, true);
    };
  }, [ctxMenu]);

  const filteredEntries = entries.filter((e) =>
    !search ||
    e.title.toLowerCase().includes(search.toLowerCase()) ||
    e.content.toLowerCase().includes(search.toLowerCase())
  );

  if (loading) return <div className="loading" style={{ flex: 1 }}><div className="spinner" /></div>;

  const imgAtts  = editorAtts.filter((a) => a.type?.startsWith('image/') || /\.(png|jpe?g|gif|webp)(\?.*)?$/i.test(a.url));
  const fileAtts = editorAtts.filter((a) => !imgAtts.includes(a));

  return (
    <div className="journal-view">

      {/* ── Entry list sidebar ── */}
      {listOpen && (
        <div className={`journal-list${mobileView === 'editor' ? ' mobile-hidden' : ''}`}>
          <div className="journal-list-hd">
            <span className="journal-list-title">Journal</span>
            <div style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
              <button className="btn btn-primary" style={{ padding: '5px 10px', fontSize: 12 }} onClick={newEntry}>
                <Plus /> New
              </button>
              <button
                className="ibtn journal-panel-toggle"
                title="Collapse sidebar"
                onClick={() => setListOpen(false)}
              >
                ‹
              </button>
            </div>
          </div>

          <div className="journal-search-wrap">
            <input
              className="finput"
              placeholder="Search entries…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{ fontSize: 12, padding: '7px 10px' }}
            />
          </div>

          {filteredEntries.length === 0 ? (
            <div className="journal-empty-list">
              {search ? 'No matching entries.' : 'No entries yet.\nClick New to start writing.'}
            </div>
          ) : (
            <div className="journal-entries-list">
              {filteredEntries.map((e) => (
                <button
                  key={e.id}
                  className={`journal-entry-btn${active?.id === e.id ? ' active' : ''}`}
                  onClick={() => selectEntry(e)}
                >
                  <div className="journal-entry-top">
                    <span className="journal-entry-title">{e.title || 'Untitled'}</span>
                    <span className="journal-entry-date">{relDate(e.updated_at)}</span>
                  </div>
                  <div className="journal-entry-preview">
                    {stripMarkdownImages(e.content).slice(0, 80) || 'No content yet…'}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── Editor pane ── */}
      <div className={`journal-editor${mobileView === 'list' ? ' mobile-hidden' : ''}`}>

        {!active ? (
          <div className="journal-editor-main">
            <div className="journal-no-entry">
              <span style={{ display: 'flex', marginBottom: 12, color: 'var(--text3)' }}><IconJournal size={36} /></span>
              <span style={{ fontSize: 14, color: 'var(--text3)' }}>
                Select an entry or create a new one
              </span>
              <button className="btn btn-primary" style={{ marginTop: 16 }} onClick={newEntry}>
                <Plus /> New Entry
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* ── Main writing area ── */}
            <div className="journal-editor-main">
              {/* Header */}
              <div className="journal-editor-hd">
                <button className="ibtn journal-back" onClick={() => setMobileView('list')}>← Entries</button>

                {/* Expand list button — shown when sidebar is collapsed */}
                {!listOpen && (
                  <button
                    className="ibtn journal-panel-toggle"
                    title="Show sidebar"
                    onClick={() => setListOpen(true)}
                  >
                    ›
                  </button>
                )}

                <span className="journal-editor-date">{fmtFull(active.created_at)}</span>
                <div className="spacer" />

                {/* Save status + upload — grouped so they stay on one line */}
                <span className="journal-hd-status">
                  {uploading && <span className="journal-upload-dot" />}
                  <span className={`journal-save-dot${saveState === 'saving' ? ' saving' : ''}`} />
                  <span className="journal-save-label">{saveState === 'saving' ? 'saving…' : 'saved'}</span>
                </span>

                {/* Attachment panel toggle */}
                <button
                  className={`ibtn journal-att-toggle-btn${attPanelOpen ? ' active' : ''}`}
                  title={attPanelOpen ? 'Hide attachments' : 'Show attachments'}
                  onClick={() => setAttPanelOpen((o) => !o)}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/>
                  </svg>
                  {editorAtts.length > 0 && (
                    <span className="journal-att-count">{editorAtts.length}</span>
                  )}
                </button>

                <button className="ibtn" style={{ color: 'var(--red)' }} title="Delete entry" onClick={() => deleteEntry(active.id)}>
                  <Trash />
                </button>
              </div>

              {/* Title */}
              <input
                className="journal-title-input"
                placeholder="Entry title…"
                value={active.title}
                onChange={(e) => updateTitle(e.target.value)}
              />

              {/* Word count + hint */}
              <div className="journal-wordcount" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span>{editorText.trim().split(/\s+/).filter(Boolean).length} words</span>
                <span style={{ fontSize: 10, color: 'var(--text3)' }}>Right-click for options</span>
              </div>

              {/* Content */}
              <textarea
                ref={textareaRef}
                className="journal-content"
                placeholder="Start writing… right-click to attach images or format text."
                value={editorText}
                onChange={(e) => updateText(e.target.value)}
                onContextMenu={openCtxMenu}
              />
            </div>

            {/* ── Attachments right panel ── */}
            {attPanelOpen && (
              <div className="journal-att-panel">
                <div className="journal-att-panel-hd">
                  <span className="journal-att-panel-title">
                    Attachments {editorAtts.length > 0 && <span className="journal-att-count">{editorAtts.length}</span>}
                  </span>
                  <button
                    className="ibtn"
                    style={{ fontSize: 11, padding: '3px 7px', borderRadius: 5, border: '1px solid var(--border)', background: 'var(--surface2)' }}
                    onClick={() => fileInputRef.current?.click()}
                    title="Add attachment"
                  >
                    + Add
                  </button>
                  <button className="ibtn journal-panel-toggle" title="Close panel" onClick={() => setAttPanelOpen(false)}>
                    ›
                  </button>
                </div>

                <div className="journal-att-panel-list">
                  {/* Upload progress skeletons */}
                  {uploading && (
                    <div className="journal-upload-loading">
                      <div className="journal-upload-spinner" />
                      <span>Uploading…</span>
                    </div>
                  )}
                  {editorAtts.length === 0 && !uploading ? (
                    <div className="journal-att-panel-empty">
                      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" style={{ opacity: .35 }}>
                        <path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/>
                      </svg>
                      <span>No attachments yet</span>
                      <button
                        className="ibtn"
                        style={{ fontSize: 11, color: 'var(--accent)', marginTop: 4 }}
                        onClick={() => fileInputRef.current?.click()}
                      >
                        Add image or PDF
                      </button>
                    </div>
                  ) : (
                    <>
                      {imgAtts.map((att, i) => (
                        <div key={att.url + i} className="journal-att-panel-item">
                          <button
                            className="journal-att-panel-img-btn"
                            type="button"
                            onClick={() => setLightbox({ items: editorAtts, index: editorAtts.indexOf(att) })}
                          >
                            <img src={att.url} alt="" className="journal-att-panel-img" />
                          </button>
                          <button
                            className="journal-att-panel-remove"
                            type="button"
                            title="Remove"
                            onClick={() => updateAtts(editorAtts.filter((_, idx) => idx !== editorAtts.indexOf(att)))}
                          >×</button>
                        </div>
                      ))}
                      {fileAtts.map((att, i) => (
                        <div key={att.url + i} className="journal-att-panel-item">
                          <button
                            className="journal-att-file-btn"
                            type="button"
                            style={{ width: '100%', justifyContent: 'flex-start' }}
                            onClick={() => setLightbox({ items: editorAtts, index: editorAtts.indexOf(att) })}
                          >
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                              <polyline points="14 2 14 8 20 8"/>
                            </svg>
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{att.name}</span>
                          </button>
                          <button
                            className="journal-att-panel-remove"
                            type="button"
                            title="Remove"
                            onClick={() => updateAtts(editorAtts.filter((_, idx) => idx !== editorAtts.indexOf(att)))}
                          >×</button>
                        </div>
                      ))}
                    </>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* ── Context menu ── */}
      {ctxMenu && (
        <div
          className="journal-ctx-menu"
          style={{ left: ctxMenu.x, top: ctxMenu.y }}
          onClick={(e) => e.stopPropagation()}
        >
          <button className="journal-ctx-item" onClick={() => { insertAtCursor('**', '**'); closeCtxMenu(); }}>
            <span className="journal-ctx-icon" style={{ fontWeight: 700 }}>B</span> Bold
          </button>
          <button className="journal-ctx-item" onClick={() => { insertAtCursor('*', '*'); closeCtxMenu(); }}>
            <span className="journal-ctx-icon" style={{ fontStyle: 'italic' }}>I</span> Italic
          </button>
          <button className="journal-ctx-item" onClick={() => { insertAtCursor('`', '`'); closeCtxMenu(); }}>
            <span className="journal-ctx-icon" style={{ fontFamily: 'monospace', fontSize: 11 }}>{`{}`}</span> Code
          </button>
          <button className="journal-ctx-item" onClick={() => { insertAtCursor('\n## '); closeCtxMenu(); }}>
            <span className="journal-ctx-icon">H</span> Heading
          </button>
          <button className="journal-ctx-item" onClick={() => { insertAtCursor('\n> '); closeCtxMenu(); }}>
            <span className="journal-ctx-icon">❝</span> Quote
          </button>
          <button className="journal-ctx-item" onClick={() => { insertAtCursor('\n- '); closeCtxMenu(); }}>
            <span className="journal-ctx-icon">•</span> List item
          </button>
          <div className="journal-ctx-sep" />
          <button className="journal-ctx-item" onClick={() => { fileInputRef.current?.click(); }}>
            <span className="journal-ctx-icon">🖼</span>
            {uploading ? 'Uploading…' : 'Insert Image / PDF'}
          </button>
        </div>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/gif,image/webp,application/pdf"
        multiple
        style={{ display: 'none' }}
        onChange={handleFileInput}
      />

      {lightbox && (
        <Lightbox
          items={lightbox.items}
          index={lightbox.index}
          onClose={() => setLightbox(null)}
          onNavigate={(idx) => setLightbox((lb) => ({ ...lb, index: idx }))}
        />
      )}
    </div>
  );
}
