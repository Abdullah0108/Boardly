'use client';

import { useState, useEffect, useRef } from 'react';
import { supabase } from '@/lib/supabase';
import { Plus, Trash, Check } from '@/components/icons';
import AttachmentUpload, { extractImagesFromText, stripImageMarkdown } from '@/components/AttachmentUpload';
import Lightbox from '@/components/Lightbox';

const PRIORITIES = ['none', 'low', 'medium', 'high'];
const PRIORITY_COLORS = { none: null, low: '#1a7a42', medium: '#9a6800', high: '#c0392b' };

export default function TodoView({ user, workspaceId }) {
  const [todos, setTodos]             = useState([]);
  const [title, setTitle]             = useState('');
  const [description, setDesc]        = useState('');
  const [priority, setPriority]       = useState('none');
  const [attachments, setAttachments] = useState([]);
  const [formOpen, setFormOpen]       = useState(false);

  const [filter, setFilter]   = useState('active');
  const [loading, setLoading] = useState(true);
  const [lightbox, setLightbox] = useState(null);
  const titleRef = useRef(null);

  useEffect(() => {
    if (!user || !workspaceId) return;
    supabase
      .from('todos')
      .select('*')
      .eq('user_id', user.id)
      .eq('workspace_id', workspaceId)
      .order('created_at', { ascending: false })
      .then(({ data }) => { setTodos(data ?? []); setLoading(false); });
  }, [user?.id, workspaceId]);

  const openForm = () => {
    setFormOpen(true);
    setTimeout(() => titleRef.current?.focus(), 60);
  };

  const resetForm = () => {
    setTitle(''); setDesc(''); setPriority('none'); setAttachments([]); setFormOpen(false);
  };

  const add = async () => {
    const t = title.trim();
    if (!t) return;
    const { data, error } = await supabase
      .from('todos')
      .insert({
        user_id:      user.id,
        workspace_id: workspaceId,
        text:         t,
        description:  description.trim(),
        priority,
        attachments,
        is_done:      false,
      })
      .select()
      .single();
    if (!error && data) {
      setTodos((p) => [data, ...p]);
      resetForm();
    }
  };

  const toggle = async (todo) => {
    const { data } = await supabase
      .from('todos').update({ is_done: !todo.is_done }).eq('id', todo.id).select().single();
    if (data) setTodos((p) => p.map((t) => (t.id === data.id ? data : t)));
  };

  const remove = async (id) => {
    await supabase.from('todos').delete().eq('id', id);
    setTodos((p) => p.filter((t) => t.id !== id));
  };

  const done  = todos.filter((t) => t.is_done).length;
  const total = todos.length;
  const pct   = total ? Math.round((done / total) * 100) : 0;

  const visible = todos.filter((t) => {
    if (filter === 'active') return !t.is_done;
    if (filter === 'done')   return t.is_done;
    return true;
  });

  const grouped = visible.reduce((acc, t) => {
    const day = new Date(t.created_at).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
    if (!acc[day]) acc[day] = [];
    acc[day].push(t);
    return acc;
  }, {});

  return (
    <div className="todo-view">
      <div className="todo-inner">
        <div className="todo-header">
          <div>
            <h2 className="todo-title">My Tasks</h2>
            <p className="todo-sub">
              {total === 0 ? 'Nothing added yet' : `${done} of ${total} completed`}
            </p>
          </div>
          {total > 0 && (
            <div className="todo-progress-wrap">
              <div className="todo-progress-bar">
                <div className="todo-progress-fill" style={{ width: `${pct}%` }} />
              </div>
              <span className="todo-pct">{pct}%</span>
            </div>
          )}
        </div>

        {/* ── Add task form ── */}
        {!formOpen ? (
          <button className="todo-add-trigger" onClick={openForm}>
            <Plus />
            <span>Add a task…</span>
          </button>
        ) : (
          <div className="todo-form">
            <input
              ref={titleRef}
              className="finput todo-form-title"
              placeholder="Task title… *"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) add(); if (e.key === 'Escape') resetForm(); }}
            />
            <textarea
              className="finput ftextarea todo-form-desc"
              placeholder="Description (optional)"
              value={description}
              onChange={(e) => setDesc(e.target.value)}
              rows={3}
            />
            <div className="todo-pri-row">
              {PRIORITIES.map((p) => (
                <button
                  key={p}
                  className={`todo-pri-btn${priority === p ? ' on' : ''}`}
                  style={priority === p && PRIORITY_COLORS[p] ? { background: PRIORITY_COLORS[p], color: '#fff', borderColor: PRIORITY_COLORS[p] } : {}}
                  onClick={() => setPriority(p)}
                  title={p.charAt(0).toUpperCase() + p.slice(1)}
                >
                  {p === 'none' ? '—' : p.charAt(0).toUpperCase() + p.slice(1)}
                </button>
              ))}
            </div>
            <div style={{ padding: '4px 0 2px' }}>
              <AttachmentUpload
                attachments={attachments}
                onChange={setAttachments}
                userId={user.id}
              />
            </div>
            <div className="todo-form-actions">
              <button className="btn btn-primary" onClick={add} disabled={!title.trim()}>
                <Plus /> Add Task
              </button>
              <button className="btn btn-ghost" onClick={resetForm}>Cancel</button>
            </div>
          </div>
        )}

        {/* Filter pills */}
        <div className="todo-filter-row">
          {['all', 'active', 'done'].map((f) => (
            <button
              key={f}
              className={`fpill${filter === f ? ' on' : ''}`}
              onClick={() => setFilter(f)}
            >
              {f.charAt(0).toUpperCase() + f.slice(1)}
              <span className="todo-pill-count">
                {f === 'all' ? total : f === 'done' ? done : total - done}
              </span>
            </button>
          ))}
        </div>

        {/* List */}
        {loading ? (
          <div className="loading" style={{ flex: 1 }}><div className="spinner" /></div>
        ) : visible.length === 0 ? (
          <div className="todo-empty">
            {filter === 'done'   ? 'No completed tasks yet.' :
             filter === 'active' ? 'All caught up! 🎉' :
             'No tasks yet — add one above.'}
          </div>
        ) : (
          <div className="todo-list">
            {Object.entries(grouped).map(([day, items]) => (
              <div key={day}>
                <div className="todo-day-label">{day}</div>
                <div className="todo-grid">
                  {items.map((t) => {
                    const inlineImages = extractImagesFromText(t.text || '').concat(
                      extractImagesFromText(t.description || '')
                    );
                    const cleanTitle = stripImageMarkdown(t.text || '');
                    const cleanDesc  = stripImageMarkdown(t.description || '');
                    const imgAtts    = (t.attachments || []).filter((a) => a.type?.startsWith('image/'));
                    const fileAtts   = (t.attachments || []).filter((a) => !a.type?.startsWith('image/'));
                    const allImages  = [
                      ...inlineImages.map((url) => ({ url, name: 'image', type: 'image/png' })),
                      ...imgAtts,
                    ];
                    const hasMedia = allImages.length > 0 || fileAtts.length > 0;

                    return (
                      <div key={t.id} className={`todo-item${t.is_done ? ' done' : ''}`}>

                        {/* ── Row 1: checkbox · title · priority · delete ── */}
                        <div className="todo-item-top">
                          <button className="todo-check" onClick={() => toggle(t)}>
                            {t.is_done && <Check />}
                          </button>
                          <span className="todo-text">{cleanTitle}</span>
                          {t.priority !== 'none' && (
                            <span
                              className="todo-badge"
                              style={{ color: PRIORITY_COLORS[t.priority], background: PRIORITY_COLORS[t.priority] + '18' }}
                            >
                              {t.priority}
                            </span>
                          )}
                          <button className="ibtn todo-del" title="Delete" onClick={() => remove(t.id)}>
                            <Trash />
                          </button>
                        </div>

                        {/* ── Row 2: description (always shown) ── */}
                        <div className="todo-desc-row">
                          {cleanDesc
                            ? <span className="todo-desc">{cleanDesc}</span>
                            : <span className="todo-no-desc">No description</span>
                          }
                        </div>

                        {/* ── Row 3: full-width attachment slider ── */}
                        {hasMedia ? (
                          <div className="todo-media-row">
                            {allImages.map((img, i) => (
                              <button
                                key={i}
                                className="todo-att-img-btn"
                                type="button"
                                title="View image"
                                onClick={(e) => { e.stopPropagation(); setLightbox({ items: [...allImages, ...fileAtts], index: i }); }}
                              >
                                <img src={img.url} alt={img.name} className="todo-att-thumb" loading="lazy" />
                              </button>
                            ))}
                            {fileAtts.map((att, i) => {
                              const isPdf = att.type === 'application/pdf' || att.name?.toLowerCase().endsWith('.pdf');
                              return (
                                <button
                                  key={i}
                                  className="todo-att-file"
                                  type="button"
                                  onClick={(e) => { e.stopPropagation(); setLightbox({ items: [...allImages, ...fileAtts], index: allImages.length + i }); }}
                                >
                                  {isPdf ? (
                                    <>
                                      <span className="todo-att-pdf-icon">PDF</span>
                                      <span className="todo-att-pdf-name">{att.name}</span>
                                    </>
                                  ) : (
                                    <>
                                      <span className="todo-att-file-generic">
                                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
                                      </span>
                                      <span className="todo-att-file-name">{att.name}</span>
                                    </>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        ) : (
                          <>
                            <div className="todo-media-divider" />
                            <div className="todo-media-row">
                              <div className="todo-no-media">
                                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                                  <rect x="3" y="3" width="18" height="18" rx="3"/>
                                  <circle cx="8.5" cy="8.5" r="1.5"/>
                                  <polyline points="21 15 16 10 5 21"/>
                                </svg>
                                No attachments
                              </div>
                            </div>
                          </>
                        )}

                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}

        {lightbox && (
          <Lightbox
            items={lightbox.items}
            index={lightbox.index}
            onClose={() => setLightbox(null)}
            onNavigate={(idx) => setLightbox((lb) => ({ ...lb, index: idx }))}
          />
        )}
      </div>
    </div>
  );
}
