'use client';

import { useState, useEffect, useRef } from 'react';
import { supabase } from '@/lib/supabase';
import Avatar from '@/components/Avatar';
import CustomSelect from '@/components/CustomSelect';
import ConfirmModal from '@/components/ConfirmModal';
import {
  X, Trash, Check,
  IconMapPin, IconRepeat, IconCalendar,
  IconUsers, IconLock, IconGlobe,
} from '@/components/icons';

// ─── Constants ───────────────────────────────────────────────────────────────

const TYPE_OPTIONS = [
  { value: 'event',      label: '📅 Event' },
  { value: 'meeting',    label: '🤝 Meeting' },
  { value: 'work_block', label: '🧱 Work Block' },
  { value: 'reminder',   label: '🔔 Reminder' },
  { value: 'milestone',  label: '🏁 Milestone' },
];

const RECUR_OPTIONS = [
  { value: '',         label: 'Does not repeat' },
  { value: 'daily',    label: 'Daily' },
  { value: 'weekdays', label: 'Every weekday (Mon–Fri)' },
  { value: 'weekly',   label: 'Weekly' },
  { value: 'monthly',  label: 'Monthly' },
];

const COLOR_PRESETS = [
  '#3b82f6', '#8b5cf6', '#0891b2', '#16a34a',
  '#dc2626', '#b45309', '#db2777', '#6b7280',
];

// ─── Helpers ─────────────────────────────────────────────────────────────────

function toLocalDT(isoStr) {
  if (!isoStr) return '';
  const d = new Date(isoStr);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function toLocalDate(isoStr) {
  if (!isoStr) return '';
  return new Date(isoStr).toISOString().slice(0, 10);
}

function localDTtoISO(localDT) {
  if (!localDT) return null;
  return new Date(localDT).toISOString();
}

function defaultStart(base) {
  const d = base ? new Date(base) : new Date();
  d.setSeconds(0, 0);
  const mins = d.getMinutes();
  d.setMinutes(mins < 30 ? 30 : 0);
  if (mins >= 30) d.setHours(d.getHours() + 1);
  return d;
}

function defaultEnd(startDate) {
  const d = new Date(startDate);
  d.setHours(d.getHours() + 1);
  return d;
}

// ─── Component ───────────────────────────────────────────────────────────────

export default function EventModal({
  event,          // null = new event, object = editing
  initialDate,    // Date object — pre-fill start when creating from cell click
  workspaceId,
  userId,
  members,        // all workspace members
  tickets,        // workspace tickets for linking
  onClose,
  onSave,
  onDelete,
}) {
  const isNew = !event?.id;

  // ── Form state
  const [title,         setTitle]         = useState('');
  const [type,          setType]          = useState('event');
  const [startDT,       setStartDT]       = useState('');
  const [endDT,         setEndDT]         = useState('');
  const [startDate,     setStartDate]     = useState('');
  const [endDate,       setEndDate]       = useState('');
  const [allDay,        setAllDay]        = useState(false);
  const [location,      setLocation]      = useState('');
  const [description,   setDescription]   = useState('');
  const [color,         setColor]         = useState('');
  const [recurrence,    setRecurrence]    = useState('');
  const [isPrivate,     setIsPrivate]     = useState(false);
  const [ticketId,      setTicketId]      = useState('');
  const [attendeeIds,   setAttendeeIds]   = useState([]);
  const [attendeeSearch, setAttendeeSearch] = useState('');
  const [saving,        setSaving]        = useState(false);
  const [deleting,      setDeleting]      = useState(false);
  const [error,         setError]         = useState('');
  const [syncToGoogle,  setSyncToGoogle]  = useState(false);
  const [gcalConnected, setGcalConnected] = useState(false);
  const [syncingGoogle, setSyncingGoogle] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const titleRef = useRef(null);

  // ── Check if Google Calendar is connected (for the "sync to Google" checkbox)
  useEffect(() => {
    if (!userId) return;
    fetch(`/api/calendar/google/status?userId=${userId}`)
      .then((r) => r.json())
      .then((d) => {
        setGcalConnected(d.connected || false);
        // Auto-check sync for existing events that have a gcal_event_id
        if (event?.gcal_event_id) setSyncToGoogle(true);
      })
      .catch(() => {});
  }, [userId]); // eslint-disable-line

  // ── Seed form from event or initialDate
  useEffect(() => {
    if (event?.id) {
      setTitle(event.title || '');
      setType(event.event_type || 'event');
      setAllDay(event.all_day || false);
      setLocation(event.location || '');
      setDescription(event.description || '');
      setColor(event.color || '');
      setRecurrence(event.recurrence_rule || '');
      setIsPrivate(event.is_private || false);
      setTicketId(event.ticket_id ? String(event.ticket_id) : '');
      if (event.all_day) {
        setStartDate(toLocalDate(event.start_at));
        setEndDate(toLocalDate(event.end_at));
      } else {
        setStartDT(toLocalDT(event.start_at));
        setEndDT(toLocalDT(event.end_at));
      }
      // Fetch attendees
      supabase
        .from('calendar_attendees')
        .select('user_id')
        .eq('event_id', event.id)
        .then(({ data }) => {
          if (data) setAttendeeIds(data.map((a) => a.user_id));
        });
    } else {
      // New event
      const start = defaultStart(initialDate);
      const end   = defaultEnd(start);
      const pad   = (n) => String(n).padStart(2, '0');
      const fmt   = (d) =>
        `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
      setStartDT(fmt(start));
      setEndDT(fmt(end));
      setStartDate(start.toISOString().slice(0, 10));
      setEndDate(start.toISOString().slice(0, 10));
      // Pre-fill type if creating work block from ticket
      if (event?.event_type) setType(event.event_type);
      if (event?.title) setTitle(event.title);
      if (event?.ticket_id) setTicketId(String(event.ticket_id));
    }
    setTimeout(() => titleRef.current?.focus(), 50);
  }, []); // eslint-disable-line

  // ── When allDay toggles, sync dates
  const handleAllDayToggle = () => {
    const next = !allDay;
    setAllDay(next);
    if (next) {
      // Extract date portion from datetime
      if (startDT) setStartDate(startDT.slice(0, 10));
      if (endDT)   setEndDate(endDT.slice(0, 10));
    } else {
      // Restore datetime with default times
      if (startDate) setStartDT(`${startDate}T09:00`);
      if (endDate)   setEndDT(`${endDate}T10:00`);
    }
  };

  // ── Attendee helpers
  const toggleAttendee = (uid) => {
    setAttendeeIds((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const filteredMembers = members.filter(
    (m) => m.user_id !== userId &&
      (m.full_name || m.user_id).toLowerCase().includes(attendeeSearch.toLowerCase())
  );

  // ── Save
  const handleSave = async () => {
    if (!title.trim()) { setError('Title is required.'); return; }
    const s = allDay ? `${startDate}T00:00:00.000Z` : localDTtoISO(startDT);
    const e = allDay ? `${endDate}T23:59:59.000Z`   : localDTtoISO(endDT);
    if (!s || !e) { setError('Start and end are required.'); return; }
    if (new Date(e) < new Date(s)) { setError('End must be after start.'); return; }

    setSaving(true); setError('');

    const row = {
      workspace_id:     workspaceId,
      created_by:       userId,
      title:            title.trim(),
      description:      description.trim(),
      event_type:       type,
      start_at:         s,
      end_at:           e,
      all_day:          allDay,
      location:         location.trim(),
      color:            color,
      is_private:       isPrivate,
      recurrence_rule:  recurrence,
      ticket_id:        ticketId ? Number(ticketId) : null,
    };

    let savedEvent;
    if (isNew) {
      const { data, error: err } = await supabase
        .from('calendar_events')
        .insert(row)
        .select()
        .maybeSingle();
      if (err) { setError(err.message); setSaving(false); return; }
      savedEvent = data;
    } else {
      const { data, error: err } = await supabase
        .from('calendar_events')
        .update({ ...row, updated_at: new Date().toISOString() })
        .eq('id', event.id)
        .select()
        .maybeSingle();
      if (err) { setError(err.message); setSaving(false); return; }
      savedEvent = data || event;
    }

    // Sync attendees
    if (savedEvent?.id) {
      // Remove old, insert new (idempotent via UNIQUE constraint)
      await supabase.from('calendar_attendees').delete().eq('event_id', savedEvent.id);
      if (attendeeIds.length > 0) {
        await supabase.from('calendar_attendees').insert(
          attendeeIds.map((uid) => ({ event_id: savedEvent.id, user_id: uid, status: 'pending' }))
        );
      }
    }

    // ── Push to Google Calendar if connected and checkbox is on
    if (syncToGoogle && gcalConnected && savedEvent) {
      setSyncingGoogle(true);
      try {
        const res = await fetch('/api/calendar/google/sync', {
          method:  'POST',
          headers: { 'Content-Type': 'application/json' },
          body:    JSON.stringify({ userId, event: savedEvent }),
        });
        const result = await res.json();
        if (result.gcalEventId && savedEvent?.id) {
          // Store the gcal_event_id back on our event record
          await supabase
            .from('calendar_events')
            .update({ gcal_event_id: result.gcalEventId })
            .eq('id', savedEvent.id);
          savedEvent = { ...savedEvent, gcal_event_id: result.gcalEventId };
        }
      } catch {
        // Non-fatal — event is saved, just not synced to Google
      } finally {
        setSyncingGoogle(false);
      }
    }

    setSaving(false);
    onSave?.(savedEvent);
    onClose();
  };

  // ── Delete
  const handleDelete = async () => {
    setDeleting(true);
    await supabase.from('calendar_events').delete().eq('id', event.id);
    setDeleting(false);
    onDelete?.(event.id);
    onClose();
  };

  const resolvedColor = color || '#3b82f6';

  return (
    <>
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal ev-modal" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="ev-modal-header" style={{ borderLeft: `4px solid ${resolvedColor}` }}>
          <div style={{ flex: 1 }}>
            <input
              ref={titleRef}
              className="ev-title-input"
              placeholder="Event title…"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSave()}
            />
          </div>
          <button className="ibtn" onClick={onClose}><X /></button>
        </div>

        <div className="ev-modal-body">
          {/* Type */}
          <div className="ev-field-row">
            <label className="ev-label">Type</label>
            <div className="ev-type-grid">
              {TYPE_OPTIONS.map((o) => (
                <button
                  key={o.value}
                  className={`ev-type-btn${type === o.value ? ' active' : ''}`}
                  onClick={() => setType(o.value)}
                >
                  {o.label}
                </button>
              ))}
            </div>
          </div>

          {/* Color picker */}
          <div className="ev-field-row">
            <label className="ev-label">Color</label>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {COLOR_PRESETS.map((c) => (
                <button
                  key={c}
                  className={`ev-color-dot${color === c ? ' active' : ''}`}
                  style={{ background: c }}
                  onClick={() => setColor(color === c ? '' : c)}
                  title={c}
                />
              ))}
            </div>
          </div>

          {/* All-day toggle */}
          <div className="ev-field-row">
            <label className="ev-label">All day</label>
            <button
              className={`toggle-btn${allDay ? ' on' : ''}`}
              onClick={handleAllDayToggle}
              aria-checked={allDay}
              role="switch"
            >
              <span className="toggle-knob" />
            </button>
          </div>

          {/* Date/time */}
          {allDay ? (
            <div className="ev-field-row">
              <label className="ev-label">Date</label>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <input
                  type="date"
                  className="finput"
                  style={{ width: 150 }}
                  value={startDate}
                  onChange={(e) => { setStartDate(e.target.value); if (!endDate || endDate < e.target.value) setEndDate(e.target.value); }}
                />
                <span style={{ fontSize: 12, color: 'var(--text3)' }}>→</span>
                <input
                  type="date"
                  className="finput"
                  style={{ width: 150 }}
                  value={endDate}
                  min={startDate}
                  onChange={(e) => setEndDate(e.target.value)}
                />
              </div>
            </div>
          ) : (
            <>
              <div className="ev-field-row">
                <label className="ev-label">Start</label>
                <input
                  type="datetime-local"
                  className="finput"
                  style={{ width: 220 }}
                  value={startDT}
                  onChange={(e) => {
                    setStartDT(e.target.value);
                    // Auto-extend end if end is before new start
                    if (endDT && e.target.value > endDT) {
                      const d = new Date(e.target.value);
                      d.setHours(d.getHours() + 1);
                      const pad = (n) => String(n).padStart(2, '0');
                      setEndDT(`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`);
                    }
                  }}
                />
              </div>
              <div className="ev-field-row">
                <label className="ev-label">End</label>
                <input
                  type="datetime-local"
                  className="finput"
                  style={{ width: 220 }}
                  value={endDT}
                  min={startDT}
                  onChange={(e) => setEndDT(e.target.value)}
                />
              </div>
            </>
          )}

          {/* Location */}
          <div className="ev-field-row">
            <label className="ev-label">
              <IconMapPin size={12} /> Location
            </label>
            <input
              className="finput"
              placeholder="Add location or meeting link…"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
            />
          </div>

          {/* Recurrence */}
          <div className="ev-field-row">
            <label className="ev-label">
              <IconRepeat size={12} /> Repeat
            </label>
            <CustomSelect
              value={recurrence}
              onChange={setRecurrence}
              options={RECUR_OPTIONS}
            />
          </div>

          {/* Linked ticket */}
          <div className="ev-field-row">
            <label className="ev-label">
              <IconCalendar size={12} /> Ticket
            </label>
            <CustomSelect
              value={ticketId}
              onChange={setTicketId}
              options={[
                { value: '', label: '— No ticket —' },
                ...tickets.map((t) => ({
                  value: String(t.id),
                  label: `#${String(t.id).slice(-5)} ${t.title}`,
                })),
              ]}
            />
          </div>

          {/* Description */}
          <div className="ev-field-col">
            <label className="ev-label">Description</label>
            <textarea
              className="finput"
              style={{ minHeight: 70, resize: 'vertical', fontFamily: 'var(--sans)' }}
              placeholder="Add details, agenda, or notes…"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          {/* Attendees */}
          <div className="ev-field-col">
            <label className="ev-label">
              <IconUsers size={12} /> Attendees
            </label>
            <input
              className="finput"
              placeholder="Search members…"
              value={attendeeSearch}
              onChange={(e) => setAttendeeSearch(e.target.value)}
            />
            <div className="ev-attendee-list">
              {filteredMembers.map((m) => {
                const selected = attendeeIds.includes(m.user_id);
                return (
                  <button
                    key={m.user_id}
                    className={`ev-attendee-row${selected ? ' selected' : ''}`}
                    onClick={() => toggleAttendee(m.user_id)}
                  >
                    <Avatar name={m.full_name || m.user_id} size={22} color={m.settings?.avatarColor || '#3b82f6'} src={m.settings?.avatar} />
                    <span style={{ flex: 1, fontSize: 13, textAlign: 'left' }}>{m.full_name || 'Member'}</span>
                    {selected && <Check size={13} style={{ color: 'var(--green)' }} />}
                  </button>
                );
              })}
              {filteredMembers.length === 0 && (
                <div style={{ fontSize: 12, color: 'var(--text3)', padding: '6px 0' }}>
                  {attendeeSearch ? 'No members found' : 'No other members in workspace'}
                </div>
              )}
            </div>
          </div>

          {/* Privacy */}
          <div className="ev-field-row">
            <label className="ev-label">
              {isPrivate ? <IconLock size={12} /> : <IconGlobe size={12} />}
              {' '}Visibility
            </label>
            <div style={{ display: 'flex', gap: 4 }}>
              {[
                { val: false, label: 'Public to workspace', icon: <IconGlobe size={12} /> },
                { val: true,  label: 'Only me',            icon: <IconLock size={12} />  },
              ].map(({ val, label, icon }) => (
                <button
                  key={String(val)}
                  className={`ev-vis-btn${isPrivate === val ? ' active' : ''}`}
                  onClick={() => setIsPrivate(val)}
                >
                  {icon} {label}
                </button>
              ))}
            </div>
          </div>

          {error && <div className="form-error" style={{ marginTop: 8 }}>{error}</div>}
        </div>

        {/* Google sync checkbox — only shown when Google Calendar is connected */}
        {gcalConnected && (
          <div style={{
            display: 'flex', alignItems: 'center', gap: 8,
            padding: '8px 20px', borderTop: '1px solid var(--border)',
            background: 'var(--surface2)',
          }}>
            <input
              type="checkbox"
              id="ev-gcal-sync"
              checked={syncToGoogle}
              onChange={(e) => setSyncToGoogle(e.target.checked)}
              style={{ accentColor: '#4285F4', width: 14, height: 14 }}
            />
            <label htmlFor="ev-gcal-sync" style={{ fontSize: 12, color: 'var(--text2)', cursor: 'pointer', userSelect: 'none' }}>
              {syncingGoogle ? 'Syncing to Google Calendar…' : (event?.gcal_event_id ? 'Update in Google Calendar' : 'Also add to Google Calendar')}
            </label>
            {event?.gcal_event_id && (
              <a
                href={`https://calendar.google.com/calendar/r`}
                target="_blank"
                rel="noopener noreferrer"
                style={{ fontSize: 11, color: '#4285F4', marginLeft: 'auto' }}
              >
                View in Google ↗
              </a>
            )}
          </div>
        )}

        {/* Footer */}
        <div className="ev-modal-footer">
          {!isNew && (
            <button
              className="btn btn-ghost"
              onClick={() => setConfirmDelete(true)}
              disabled={deleting}
              style={{ color: 'var(--red)', marginRight: 'auto' }}
            >
              <Trash size={13} /> {deleting ? 'Deleting…' : 'Delete'}
            </button>
          )}
          <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" onClick={handleSave} disabled={saving || syncingGoogle}>
            <Check size={13} /> {saving || syncingGoogle ? 'Saving…' : isNew ? 'Create Event' : 'Save Changes'}
          </button>
        </div>
      </div>
    </div>

    {confirmDelete && (
      <ConfirmModal
        title="Delete event?"
        message="This event will be permanently deleted and cannot be recovered."
        confirmLabel="Delete"
        danger
        onConfirm={handleDelete}
        onCancel={() => setConfirmDelete(false)}
      />
    )}
    </>
  );
}
