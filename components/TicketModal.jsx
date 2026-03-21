'use client';

import { useState, useRef, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { COLS, uid, parseMentions, fmtD } from '@/lib/constants';
import Avatar from '@/components/Avatar';
import CustomSelect from '@/components/CustomSelect';
import AttachmentUpload, { extractImagesFromText, stripImageMarkdown } from '@/components/AttachmentUpload';
import Lightbox from '@/components/Lightbox';
import TimerButton, { fmtMinutes } from '@/components/TimeTracker/TimerButton';
import TimeEntryForm from '@/components/TimeTracker/TimeEntryForm';
import { X, Plus, Check, Send, Trash, IconEdit2, IconCalendar } from '@/components/icons';
import EventModal from '@/components/Calendar/EventModal';

const PRIORITY_OPTS = [
  { value: 'low',    label: 'Low',    color: '#16a34a' },
  { value: 'medium', label: 'Medium', color: '#b45309' },
  { value: 'high',   label: 'High',   color: '#dc2626' },
];

const STATUS_OPTS = COLS.map((c) => ({ value: c.id, label: c.label, color: c.color }));

export default function TicketModal({ ticket, onClose, onSave, onDelete, isNew, teamMembers, currentUser, currentMember, onNotify, activeTimer, onTimerStart, onTimerStop, workspaceId, canEdit = true, canDelete = true }) {
  // Strip any embedded ![screenshot](url) markdown from the description and move
  // those images into attachments so the textarea never shows raw markdown links.
  const initDescription = ticket ? stripImageMarkdown(ticket.description || '') : '';
  const initAttachments = (() => {
    const base = ticket?.attachments || [];
    const mdImgs = extractImagesFromText(ticket?.description || '')
      .filter((url) => !base.some((a) => a.url === url))
      .map((url) => ({ url, name: 'screenshot', type: 'image/png' }));
    return [...base, ...mdImgs];
  })();

  const [form, setForm] = useState(
    ticket
      ? { ...ticket, description: initDescription }
      : { id: uid(), title: '', description: '', assignee: null, priority: 'medium', dueDate: '', status: 'todo', comments: [] }
  );
  const [comment, setComment]     = useState('');
  const [showM, setShowM]         = useState(false);
  const [mq, setMq]               = useState('');
  const [saving, setSaving]       = useState(false);
  const [errors, setErrors]       = useState({});
  const [attachments, setAttachments] = useState(initAttachments);
  const [lightbox, setLightbox]       = useState(null);
  const [timeLog,   setTimeLog]       = useState([]);
  const [editTE,    setEditTE]        = useState(null);   // null | 'new' | entry object
  const [showSchedule, setShowSchedule] = useState(false);
  const cRef     = useRef(null);
  const titleRef = useRef(null);

  // Load time entries for this ticket (only for existing tickets)
  useEffect(() => {
    if (isNew || !ticket?.id || !workspaceId) return;
    supabase
      .from('time_entries')
      .select('*')
      .eq('ticket_id', ticket.id)
      .eq('is_running', false)
      .order('date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(50)
      .then(({ data }) => setTimeLog(data ?? []));
  }, [ticket?.id, isNew, workspaceId]);

  useEffect(() => { if (isNew) setTimeout(() => titleRef.current?.focus(), 100); }, [isNew]);

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const memberAvatar = (userId) => {
    const m = teamMembers.find((m) => m.user_id === userId);
    return { name: m?.full_name || '?', color: m?.settings?.avatarColor || '#3b82f6', src: m?.settings?.avatar || null };
  };

  // Use currentMember directly so founders (not in teamMembers) still get their avatar
  const meAvatar = currentMember
    ? { name: currentMember.full_name || '?', color: currentMember.settings?.avatarColor || '#3b82f6', src: currentMember.settings?.avatar || null }
    : memberAvatar(currentUser?.id);

  const onCChange = (e) => {
    const val = e.target.value;
    setComment(val);
    const ai = val.lastIndexOf('@');
    if (ai !== -1 && val.length - ai < 22) { setMq(val.slice(ai + 1).toLowerCase()); setShowM(true); }
    else setShowM(false);
  };

  const insertM = (m) => {
    const ai = comment.lastIndexOf('@');
    setComment(comment.slice(0, ai) + '@' + m.full_name + ' ');
    setShowM(false);
    cRef.current?.focus();
  };

  const submitC = (completion = false) => {
    const text = comment.trim() || (completion ? 'Marked as complete.' : '');
    if (!text) return;
    const now = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
    const authorName = currentMember?.full_name || teamMembers.find((m) => m.user_id === currentUser.id)?.full_name || 'You';
    const newC = { id: uid(), author_id: currentUser.id, author_name: authorName, text, time: now, completion };
    const updated = { ...form, comments: [...form.comments, newC] };
    if (completion) updated.status = 'done';
    setForm(updated);
    setComment('');
    if (!isNew) onSave(updated);
    // Fire mention notifications for @mentions in the comment
    if (onNotify && text) onNotify(text, form.title, form.id);
  };

  const handleSave = async () => {
    const e = {};
    if (!form.title.trim())       e.title       = 'Title is required';
    if (!form.assignee)           e.assignee    = 'Assignee is required';
    if (!form.description.trim()) e.description = 'Description is required';
    if (Object.keys(e).length) { setErrors(e); return; }
    setErrors({});
    setSaving(true);
    await onSave({ ...form, attachments });
    setSaving(false);
    onClose();
  };

  const assigneeOpts = [
    { value: '', label: 'Unassigned' },
    ...teamMembers.map((m) => ({ value: m.user_id, label: m.full_name })),
  ];

  const filtered = teamMembers.filter((m) => m.full_name?.toLowerCase().includes(mq));

  return (
    <div className="overlay" onClick={(e) => { if (e.target === e.currentTarget && !lightbox) onClose(); }}>
      <div className="modal">
        <div className="modal-hd">
          <div className="modal-hd-left">
            <div className="ticket-id" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              {isNew ? 'NEW TICKET' : `#${String(form.id).slice(-6).toUpperCase()}`}
              {!isNew && workspaceId && currentUser && (
                <>
                  <TimerButton
                    ticketId={form.id}
                    workspaceId={workspaceId}
                    userId={currentUser.id}
                    activeTimer={activeTimer}
                    onTimerStart={(e) => { onTimerStart?.(e); }}
                    onTimerStop={(e) => {
                      onTimerStop?.(e);
                      if (e && !e.is_running) setTimeLog(prev => [e, ...prev.filter(t => t.id !== e.id)]);
                    }}
                    size="sm"
                  />
                  <button
                    className="ibtn"
                    title="Schedule work block on calendar"
                    style={{ fontSize: 11, gap: 4, padding: '3px 8px', borderRadius: 6, border: '1px solid var(--border)' }}
                    onClick={() => setShowSchedule(true)}
                  >
                    <IconCalendar size={12} />
                    <span style={{ fontSize: 11 }}>Schedule</span>
                  </button>
                </>
              )}
            </div>
            <input
              ref={titleRef}
              className={`modal-title${errors.title ? ' field-error-input' : ''}`}
              value={form.title}
              onChange={(e) => { set('title', e.target.value); if (errors.title) setErrors((p) => ({ ...p, title: '' })); }}
              placeholder="Give this ticket a title… *"
            />
            {errors.title && <span className="field-error-msg">{errors.title}</span>}
          </div>
          <button className="ibtn" onClick={onClose}><X /></button>
        </div>

        <div className="modal-body">
          <div className="field-row">
            <div className="field" style={{ flex: 1.4, minWidth: 120 }}>
              <div className="flabel">Assignee <span style={{ color: 'var(--red)' }}>*</span></div>
              <CustomSelect
                value={form.assignee || ''}
                onChange={(v) => { set('assignee', v || null); if (errors.assignee) setErrors((p) => ({ ...p, assignee: '' })); }}
                options={assigneeOpts}
                hasError={!!errors.assignee}
              />
              {errors.assignee && <span className="field-error-msg">{errors.assignee}</span>}
            </div>
            <div className="field" style={{ flex: 1, minWidth: 100 }}>
              <div className="flabel">Priority</div>
              <CustomSelect
                value={form.priority}
                onChange={(v) => set('priority', v)}
                options={PRIORITY_OPTS}
              />
            </div>
            <div className="field" style={{ flex: 1.2, minWidth: 120 }}>
              <div className="flabel">Status</div>
              <CustomSelect
                value={form.status}
                onChange={(v) => set('status', v)}
                options={STATUS_OPTS}
              />
            </div>
            <div className="field" style={{ flex: 1, minWidth: 120 }}>
              <div className="flabel">Due Date</div>
              <input type="date" className="finput" value={form.dueDate || ''} onChange={(e) => set('dueDate', e.target.value)} />
            </div>
          </div>

          <div className="field">
            <div className="flabel">Description <span style={{ color: 'var(--red)' }}>*</span></div>
            <textarea
              className={`ftextarea${errors.description ? ' field-error-input' : ''}`}
              value={form.description}
              onChange={(e) => { set('description', e.target.value); if (errors.description) setErrors((p) => ({ ...p, description: '' })); }}
              placeholder="What needs to be done?"
            />
            {errors.description && <span className="field-error-msg">{errors.description}</span>}
          </div>

          {/* File attachments */}
          <div className="field">
            <div className="flabel">Attachments</div>
            <AttachmentUpload
              attachments={attachments}
              onChange={setAttachments}
              userId={currentUser?.id}
            />
          </div>

          {/* ── Time Log ── */}
          {!isNew && workspaceId && (
            <div className="tl-section">
              <div className="tl-header">
                <span className="tl-title">Time Logged</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  {timeLog.length > 0 && (
                    <span className="tl-summary">
                      {fmtMinutes(timeLog.reduce((s, e) => s + (e.duration_minutes || 0), 0))} total
                    </span>
                  )}
                  <button
                    style={{ fontSize: 11, color: 'var(--accent)', background: 'none', border: 'none', cursor: 'pointer', fontWeight: 600 }}
                    onClick={() => setEditTE('new')}
                  >
                    + Log
                  </button>
                </div>
              </div>
              {timeLog.length === 0 ? (
                <div className="tl-empty">No time logged yet.</div>
              ) : (
                timeLog.slice(0, 5).map((e) => {
                  const memberName = teamMembers.find(m => m.user_id === e.user_id)?.full_name || (e.user_id === currentUser?.id ? currentMember?.full_name : null) || 'Unknown';
                  return (
                    <div key={e.id} className="tl-entry">
                      <span className="tl-entry-user">{memberName}</span>
                      <span className="tl-entry-desc">{e.description || '—'}</span>
                      <span className="tl-entry-date">{fmtD(e.date)}</span>
                      <span className="tl-entry-dur">{fmtMinutes(e.duration_minutes)}</span>
                      {e.user_id === currentUser?.id && (
                        <button className="tt-entry-btn" style={{ opacity: 1, marginLeft: 2 }} onClick={() => setEditTE(e)}>
                          <IconEdit2 size={11} />
                        </button>
                      )}
                    </div>
                  );
                })
              )}
              {timeLog.length > 5 && (
                <div style={{ fontSize: 11, color: 'var(--text3)', marginTop: 4 }}>
                  +{timeLog.length - 5} more entries
                </div>
              )}
            </div>
          )}

          <div>
            <div className="thread-hd">
              Thread · {form.comments.length} comment{form.comments.length !== 1 ? 's' : ''}
            </div>
            {form.comments.length === 0 && (
              <div style={{ fontSize: 12, color: 'var(--text3)', padding: '2px 0 10px' }}>No comments yet.</div>
            )}
            {form.comments.map((c) => {
              const parts = parseMentions(c.text);
              const av = memberAvatar(c.author_id);
              return (
                <div key={c.id} className="comment">
                  <Avatar name={av.name} color={av.color} src={av.src} size={28} />
                  <div className="comment-r">
                    <div className="c-meta">
                      <span className="c-author">{c.author_name}</span>
                      <span className="c-time">{c.time}</span>
                      {c.completion && <span className="c-tag">✓ complete</span>}
                    </div>
                    <div className={c.completion ? 'c-done' : ''}>
                      <div className="c-body">
                        {parts.map((p, i) =>
                          p.t === 'mention'
                            ? <span key={i} className="at">{p.v}</span>
                            : <span key={i}>{p.v}</span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}

            <div style={{ marginTop: 14 }}>
              <div className="c-input-wrap">
                <Avatar name={meAvatar.name} color={meAvatar.color} src={meAvatar.src} size={28} />
                <textarea
                  ref={cRef}
                  className="c-input"
                  placeholder="Add a comment… use @ to mention"
                  value={comment}
                  onChange={onCChange}
                  onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submitC(); } }}
                  rows={2}
                />
                <button className="btn btn-ghost" onClick={() => submitC()} style={{ padding: '8px 12px' }}><Send /></button>
                {showM && filtered.length > 0 && (
                  <div className="mention-dd">
                    {filtered.map((m) => {
                      const mav = memberAvatar(m.user_id);
                      return (
                        <div key={m.user_id} className="mention-item" onClick={() => insertM(m)}>
                          <Avatar name={mav.name} color={mav.color} src={mav.src} size={22} />
                          <span style={{ fontSize: 13, fontWeight: 500 }}>{m.full_name}</span>
                          <span style={{ fontSize: 11, color: 'var(--text3)', fontFamily: 'var(--mono)' }}>{m.role}</span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="modal-ft">
          {canEdit && (
            <button className="btn btn-blue" onClick={handleSave} disabled={saving}>
              {saving ? 'Saving…' : isNew ? <><Plus /> Create Ticket</> : <><Check /> Save Changes</>}
            </button>
          )}
          {!canEdit && (
            <span style={{ fontSize: 11, color: 'var(--text3)', padding: '0 4px' }}>View only — you don't have edit access.</span>
          )}
          {form.status !== 'done' && !isNew && canEdit && (
            <button className="btn btn-success" onClick={() => submitC(true)}><Check /> Mark Complete</button>
          )}
          <div className="spacer" />
          {!isNew && canDelete && (
            <button className="btn btn-danger" onClick={() => { onDelete(form.id); onClose(); }}>
              <Trash /> Delete
            </button>
          )}
        </div>
      </div>

      {lightbox && (
        <Lightbox
          items={lightbox.items}
          index={lightbox.index}
          onClose={() => setLightbox(null)}
          onNavigate={(idx) => setLightbox((lb) => ({ ...lb, index: idx }))}
        />
      )}

      {editTE && (
        <TimeEntryForm
          entry={editTE === 'new' ? { ticket_id: form.id } : editTE}
          workspaceId={workspaceId}
          userId={currentUser?.id}
          tickets={[{ id: form.id, title: form.title }]}
          onSave={(saved) => {
            setTimeLog(prev => {
              const idx = prev.findIndex(e => e.id === saved.id);
              if (idx >= 0) return prev.map(e => e.id === saved.id ? saved : e);
              return [saved, ...prev];
            });
          }}
          onDelete={(id) => setTimeLog(prev => prev.filter(e => e.id !== id))}
          onClose={() => setEditTE(null)}
        />
      )}

      {showSchedule && workspaceId && currentUser && (
        <EventModal
          event={{ event_type: 'work_block', title: `Work: ${form.title}`, ticket_id: form.id }}
          workspaceId={workspaceId}
          userId={currentUser.id}
          members={teamMembers || []}
          tickets={[{ id: form.id, title: form.title }]}
          onClose={() => setShowSchedule(false)}
          onSave={() => {}}
          onDelete={() => {}}
        />
      )}
    </div>
  );
}
