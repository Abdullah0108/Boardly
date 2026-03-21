'use client';

import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { supabase } from '@/lib/supabase';
import { fmtD } from '@/lib/constants';
import Avatar from '@/components/Avatar';
import EventModal from './EventModal';
import ConfirmModal from '@/components/ConfirmModal';
import { Plus, IconChevLeft, IconChevRight, IconCalendar, IconRepeat } from '@/components/icons';
import { useGoogleCalendar } from './useGoogleCalendar';

// ─── Constants ───────────────────────────────────────────────────────────────

const HOUR_H   = 60; // px per hour in week/day view
const DAY_NAMES_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_NAMES     = [
  'January','February','March','April','May','June',
  'July','August','September','October','November','December',
];

const TYPE_META = {
  event:         { color: '#3b82f6', label: 'Event'      },
  meeting:       { color: '#8b5cf6', label: 'Meeting'    },
  work_block:    { color: '#0891b2', label: 'Work Block' },
  reminder:      { color: '#b45309', label: 'Reminder'   },
  milestone:     { color: '#16a34a', label: 'Milestone'  },
  task_deadline: { color: '#dc2626', label: 'Task Due'   },
};

const FILTER_TYPES = ['all', ...Object.keys(TYPE_META)];

// ─── Pure helpers ─────────────────────────────────────────────────────────────

const pad  = (n) => String(n).padStart(2, '0');
const isoD = (d) => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;

function addDays(d, n) {
  const r = new Date(d); r.setDate(r.getDate() + n); return r;
}

function startOfWeek(d) {
  const r = new Date(d);
  r.setDate(r.getDate() - r.getDay());
  r.setHours(0, 0, 0, 0);
  return r;
}

function isToday(d) {
  const t = new Date();
  return d.getFullYear() === t.getFullYear() &&
         d.getMonth()    === t.getMonth()    &&
         d.getDate()     === t.getDate();
}

function minutesFromMidnight(d) {
  return d.getHours() * 60 + d.getMinutes();
}

// Build a 35 or 42-cell month grid
function getMonthGrid(year, month) {
  const firstDay    = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const prevDays    = new Date(year, month, 0).getDate();
  const cells = [];
  for (let i = firstDay - 1; i >= 0; i--)
    cells.push({ date: new Date(year, month - 1, prevDays - i), cur: false });
  for (let d = 1; d <= daysInMonth; d++)
    cells.push({ date: new Date(year, month, d), cur: true });
  let nx = 1;
  while (cells.length % 7 !== 0 || cells.length < 35)
    cells.push({ date: new Date(year, month + 1, nx++), cur: false });
  return cells;
}

// Expand a recurring event into concrete instances within a date range
function expandEvent(ev, rangeStart, rangeEnd) {
  const s = new Date(ev.start_at);
  const e = new Date(ev.end_at);
  if (!ev.recurrence_rule) {
    if (e < rangeStart || s > rangeEnd) return [];
    return [ev];
  }
  const duration = e - s;
  const instances = [];
  let cur = new Date(s);
  const step = () => {
    switch (ev.recurrence_rule) {
      case 'daily':    cur = addDays(cur, 1); break;
      case 'weekly':   cur = addDays(cur, 7); break;
      case 'weekdays': do { cur = addDays(cur, 1); } while (cur.getDay() === 0 || cur.getDay() === 6); break;
      case 'monthly':  cur = new Date(cur); cur.setMonth(cur.getMonth() + 1); break;
      default: return false;
    }
    return true;
  };
  for (let i = 0; i < 500 && cur <= rangeEnd; i++) {
    if (cur >= rangeStart) {
      instances.push({
        ...ev,
        id: `${ev.id}::${isoD(cur)}`,
        _parentId: ev.id,
        start_at: cur.toISOString(),
        end_at: new Date(cur.getTime() + duration).toISOString(),
      });
    }
    if (!step()) break;
  }
  return instances;
}

// Normalize DB events + ticket due-dates → unified shape
function normalizeEvents(dbEvents, tickets, rangeStart, rangeEnd) {
  const all = [];

  for (const ev of dbEvents) {
    for (const inst of expandEvent(ev, rangeStart, rangeEnd)) {
      all.push({
        id:          inst.id,
        _dbId:       inst._parentId || inst.id,
        title:       inst.title,
        type:        inst.event_type,
        startAt:     new Date(inst.start_at),
        endAt:       new Date(inst.end_at),
        allDay:      inst.all_day,
        color:       inst.color || TYPE_META[inst.event_type]?.color || '#3b82f6',
        location:    inst.location,
        description: inst.description,
        isPrivate:   inst.is_private,
        ticketId:    inst.ticket_id,
        recurrence:  inst.recurrence_rule,
        createdBy:   inst.created_by,
        source:      'calendar',
        raw:         inst,
      });
    }
  }

  for (const t of tickets) {
    if (!t.due_date) continue;
    const d = new Date(t.due_date + 'T12:00:00');
    if (d < rangeStart || d > rangeEnd) continue;
    all.push({
      id:      `ticket_${t.id}`,
      title:   t.title,
      type:    'task_deadline',
      startAt: d,
      endAt:   d,
      allDay:  true,
      color:   t.status === 'done' ? '#94a3b8' : TYPE_META.task_deadline.color,
      source:  'ticket',
      raw:     t,
    });
  }

  return all.sort((a, b) => a.startAt - b.startAt);
}

// Assign non-overlapping columns for time-grid events in one day
function assignColumns(events) {
  const sorted = [...events].sort((a, b) => a.startAt - b.startAt);
  const cols = [];    // cols[i] = endAt of last event in column i
  const assignments = {};
  for (const ev of sorted) {
    let col = 0;
    while (col < cols.length && ev.startAt < cols[col]) col++;
    cols[col] = ev.endAt;
    assignments[ev.id] = { col, total: cols.length };
  }
  // Second pass: fix total (some events may have been assigned before we knew the max)
  const maxCols = cols.length || 1;
  for (const key of Object.keys(assignments)) assignments[key].total = maxCols;
  return assignments;
}

// ─── Sub-components ───────────────────────────────────────────────────────────

/* Mini calendar in sidebar */
function MiniCalendar({ currentDate, selectedDate, onDateSelect, onMonthChange, eventDates }) {
  const year  = currentDate.getFullYear();
  const month = currentDate.getMonth();
  const cells = getMonthGrid(year, month);
  const today = isoD(new Date());
  const selD  = selectedDate ? isoD(selectedDate) : null;

  return (
    <div className="mini-cal">
      <div className="mini-cal-header">
        <button className="mini-cal-nav" onClick={() => onMonthChange(-1)}><IconChevLeft size={12} /></button>
        <span className="mini-cal-title">{MONTH_NAMES[month].slice(0,3)} {year}</span>
        <button className="mini-cal-nav" onClick={() => onMonthChange(1)}><IconChevRight size={12} /></button>
      </div>
      <div className="mini-cal-grid">
        {DAY_NAMES_SHORT.map((d) => (
          <div key={d} className="mini-cal-dayname">{d[0]}</div>
        ))}
        {cells.map((c, i) => {
          const ds = isoD(c.date);
          const hasEvt = eventDates.has(ds);
          return (
            <button
              key={i}
              className={[
                'mini-cal-day',
                !c.cur    ? 'other'      : '',
                ds === today ? 'today-d' : '',
                ds === selD  ? 'selected-d' : '',
              ].filter(Boolean).join(' ')}
              onClick={() => onDateSelect(c.date)}
            >
              {c.date.getDate()}
              {hasEvt && <span className="mini-dot" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* Single event chip for month grid */
function EventChip({ ev, onClick, onDragStart }) {
  const bg = ev.color;
  return (
    <div
      className="cal-event-chip"
      style={{ background: bg, opacity: ev.allDay ? 1 : 0.9 }}
      draggable
      onDragStart={(e) => { e.stopPropagation(); onDragStart(ev); }}
      onClick={(e) => { e.stopPropagation(); onClick(ev); }}
      title={ev.title}
    >
      {ev.recurrence && <IconRepeat size={9} style={{ flexShrink: 0, opacity: 0.8 }} />}
      {!ev.allDay && (
        <span style={{ opacity: 0.85, fontSize: 10 }}>
          {pad(ev.startAt.getHours())}:{pad(ev.startAt.getMinutes())}
        </span>
      )}
      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        {ev.title}
      </span>
    </div>
  );
}

/* Month grid view */
function MonthGrid({ events, year, month, onCellClick, onEventClick, onDrop }) {
  const cells  = getMonthGrid(year, month);
  const today  = isoD(new Date());
  const [dragId, setDragId] = useState(null);
  const [dragOver, setDragOver] = useState(null);

  // Group events by date (all-day + timed)
  const byDate = useMemo(() => {
    const map = {};
    for (const ev of events) {
      const key = isoD(ev.startAt);
      if (!map[key]) map[key] = [];
      map[key].push(ev);
    }
    return map;
  }, [events]);

  const MAX_VISIBLE = 3;

  return (
    <div className="cal-month-wrap">
      <div className="cal-month-daynames">
        {DAY_NAMES_SHORT.map((d) => (
          <div key={d} className="cal-month-dayname">{d}</div>
        ))}
      </div>
      <div className="cal-month-grid">
        {cells.map((c, i) => {
          const ds       = isoD(c.date);
          const dayEvts  = byDate[ds] || [];
          const visible  = dayEvts.slice(0, MAX_VISIBLE);
          const overflow = dayEvts.length - MAX_VISIBLE;
          const isOver   = dragOver === ds;

          return (
            <div
              key={i}
              className={[
                'cal-month-cell',
                !c.cur       ? 'other-month' : '',
                ds === today ? 'today'       : '',
                isOver       ? 'drag-over'   : '',
              ].filter(Boolean).join(' ')}
              onClick={() => onCellClick(c.date)}
              onDragOver={(e) => { e.preventDefault(); setDragOver(ds); }}
              onDragLeave={() => setDragOver(null)}
              onDrop={(e) => { e.preventDefault(); setDragOver(null); onDrop(dragId, c.date); }}
            >
              <div className="cal-day-num">{c.date.getDate()}</div>
              {visible.map((ev) => (
                <EventChip
                  key={ev.id}
                  ev={ev}
                  onClick={onEventClick}
                  onDragStart={(ev) => setDragId(ev)}
                />
              ))}
              {overflow > 0 && (
                <div className="cal-more-link" onClick={(e) => { e.stopPropagation(); onCellClick(c.date); }}>
                  +{overflow} more
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* Week grid view (7-column time-based) */
function WeekGrid({ events, weekStart, userId, onSlotClick, onEventClick }) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const today = isoD(new Date());
  const nowMinutes = minutesFromMidnight(new Date());
  const timeRef = useRef(null);

  // Scroll to current time on mount
  useEffect(() => {
    if (timeRef.current) {
      timeRef.current.scrollTop = Math.max(0, (nowMinutes / 60) * HOUR_H - 200);
    }
  }, []);

  // Separate all-day vs timed
  const allDayByDate = useMemo(() => {
    const map = {};
    for (const ev of events) {
      if (!ev.allDay) continue;
      const key = isoD(ev.startAt);
      if (!map[key]) map[key] = [];
      map[key].push(ev);
    }
    return map;
  }, [events]);

  const timedByDate = useMemo(() => {
    const map = {};
    for (const ev of events) {
      if (ev.allDay) continue;
      const key = isoD(ev.startAt);
      if (!map[key]) map[key] = [];
      map[key].push(ev);
    }
    return map;
  }, [events]);

  return (
    <div className="cal-time-wrap" ref={timeRef}>
      {/* Sticky header row */}
      <div className="cal-time-header" style={{ gridTemplateColumns: `52px repeat(7, 1fr)` }}>
        <div />
        {days.map((d) => {
          const ds = isoD(d);
          return (
            <div key={ds} className="cal-time-day-col">
              <div className="cal-time-day-label">{DAY_NAMES_SHORT[d.getDay()]}</div>
              <div className={`cal-time-day-num${ds === today ? ' today-num' : ''}`}>
                {d.getDate()}
              </div>
            </div>
          );
        })}
      </div>

      {/* All-day strip */}
      <div className="cal-allday-strip" style={{ gridTemplateColumns: `52px repeat(7, 1fr)` }}>
        <div className="cal-allday-label">all-day</div>
        {days.map((d) => {
          const ds = isoD(d);
          const evts = allDayByDate[ds] || [];
          return (
            <div key={ds} className="cal-allday-col">
              {evts.map((ev) => (
                <div
                  key={ev.id}
                  className="cal-event-chip"
                  style={{ background: ev.color, marginBottom: 1 }}
                  onClick={() => onEventClick(ev)}
                  title={ev.title}
                >
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {ev.title}
                  </span>
                </div>
              ))}
            </div>
          );
        })}
      </div>

      {/* Time body */}
      <div className="cal-time-body">
        {/* Hour labels */}
        <div className="cal-time-labels">
          {Array.from({ length: 24 }, (_, h) => (
            <div key={h} className="cal-time-label" style={{ height: HOUR_H }}>
              {h === 0 ? '' : `${pad(h)}:00`}
            </div>
          ))}
        </div>

        {/* Day columns */}
        <div className="cal-time-cols" style={{ gridTemplateColumns: `repeat(7, 1fr)` }}>
          {days.map((d) => {
            const ds   = isoD(d);
            const evts = timedByDate[ds] || [];
            const cols = assignColumns(evts);

            return (
              <div
                key={ds}
                className="cal-time-col"
                style={{ height: HOUR_H * 24 }}
                onClick={(e) => {
                  const rect  = e.currentTarget.getBoundingClientRect();
                  const pct   = (e.clientY - rect.top) / rect.height;
                  const mins  = Math.floor(pct * 24 * 60 / 30) * 30;
                  const click = new Date(d);
                  click.setHours(Math.floor(mins / 60), mins % 60, 0, 0);
                  onSlotClick(click);
                }}
              >
                {/* Hour grid lines */}
                {Array.from({ length: 24 }, (_, h) => (
                  <div key={h} className="cal-hour-line" style={{ top: h * HOUR_H }} />
                ))}

                {/* Now line (today only) */}
                {ds === today && (
                  <div className="cal-now-line" style={{ top: (nowMinutes / 60) * HOUR_H }}>
                    <div className="cal-now-dot" />
                  </div>
                )}

                {/* Timed events */}
                {evts.map((ev) => {
                  const startMin = minutesFromMidnight(ev.startAt);
                  const durMin   = Math.max((ev.endAt - ev.startAt) / 60000, 15);
                  const { col, total } = cols[ev.id] || { col: 0, total: 1 };
                  const w   = 100 / total;
                  return (
                    <div
                      key={ev.id}
                      className="cal-time-event"
                      style={{
                        top:        (startMin / 60) * HOUR_H,
                        height:     Math.max((durMin / 60) * HOUR_H, 20),
                        left:       `${col * w + 0.5}%`,
                        width:      `${w - 1}%`,
                        background: ev.color,
                      }}
                      onClick={(e) => { e.stopPropagation(); onEventClick(ev); }}
                      title={ev.title}
                    >
                      <div style={{ fontWeight: 600, fontSize: 11, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {ev.title}
                      </div>
                      {durMin >= 30 && (
                        <div style={{ fontSize: 10, opacity: 0.85 }}>
                          {pad(ev.startAt.getHours())}:{pad(ev.startAt.getMinutes())} – {pad(ev.endAt.getHours())}:{pad(ev.endAt.getMinutes())}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* Day grid view — single column time-based */
function DayGrid({ events, date, onSlotClick, onEventClick }) {
  const today = isoD(new Date());
  const ds = isoD(date);
  const nowMinutes = minutesFromMidnight(new Date());
  const timeRef = useRef(null);

  useEffect(() => {
    if (timeRef.current)
      timeRef.current.scrollTop = Math.max(0, (nowMinutes / 60) * HOUR_H - 200);
  }, []);

  const dayEvents = events.filter((ev) => isoD(ev.startAt) === ds);
  const allDay    = dayEvents.filter((ev) => ev.allDay);
  const timed     = dayEvents.filter((ev) => !ev.allDay);
  const cols      = assignColumns(timed);

  return (
    <div className="cal-time-wrap" ref={timeRef}>
      {/* Header */}
      <div className="cal-time-header" style={{ gridTemplateColumns: '52px 1fr' }}>
        <div />
        <div className="cal-time-day-col">
          <div className="cal-time-day-label">{DAY_NAMES_SHORT[date.getDay()]}</div>
          <div className={`cal-time-day-num${ds === today ? ' today-num' : ''}`}>
            {date.getDate()}
          </div>
        </div>
      </div>

      {/* All-day strip */}
      {allDay.length > 0 && (
        <div className="cal-allday-strip" style={{ gridTemplateColumns: '52px 1fr' }}>
          <div className="cal-allday-label">all-day</div>
          <div className="cal-allday-col">
            {allDay.map((ev) => (
              <div
                key={ev.id}
                className="cal-event-chip"
                style={{ background: ev.color, marginBottom: 2 }}
                onClick={() => onEventClick(ev)}
              >
                {ev.title}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Body */}
      <div className="cal-time-body">
        <div className="cal-time-labels">
          {Array.from({ length: 24 }, (_, h) => (
            <div key={h} className="cal-time-label" style={{ height: HOUR_H }}>
              {h === 0 ? '' : `${pad(h)}:00`}
            </div>
          ))}
        </div>

        <div className="cal-time-cols" style={{ gridTemplateColumns: '1fr' }}>
          <div
            className="cal-time-col"
            style={{ height: HOUR_H * 24 }}
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const pct  = (e.clientY - rect.top) / rect.height;
              const mins = Math.floor(pct * 24 * 60 / 30) * 30;
              const click = new Date(date);
              click.setHours(Math.floor(mins / 60), mins % 60, 0, 0);
              onSlotClick(click);
            }}
          >
            {Array.from({ length: 24 }, (_, h) => (
              <div key={h} className="cal-hour-line" style={{ top: h * HOUR_H }} />
            ))}
            {ds === today && (
              <div className="cal-now-line" style={{ top: (nowMinutes / 60) * HOUR_H }}>
                <div className="cal-now-dot" />
              </div>
            )}
            {timed.map((ev) => {
              const startMin = minutesFromMidnight(ev.startAt);
              const durMin   = Math.max((ev.endAt - ev.startAt) / 60000, 15);
              const { col, total } = cols[ev.id] || { col: 0, total: 1 };
              const w = 100 / total;
              return (
                <div
                  key={ev.id}
                  className="cal-time-event"
                  style={{
                    top:        (startMin / 60) * HOUR_H,
                    height:     Math.max((durMin / 60) * HOUR_H, 20),
                    left:       `${col * w + 0.5}%`,
                    width:      `${w - 1}%`,
                    background: ev.color,
                  }}
                  onClick={(e) => { e.stopPropagation(); onEventClick(ev); }}
                >
                  <div style={{ fontWeight: 600, fontSize: 12 }}>{ev.title}</div>
                  {durMin >= 30 && (
                    <div style={{ fontSize: 10, opacity: 0.85 }}>
                      {pad(ev.startAt.getHours())}:{pad(ev.startAt.getMinutes())} – {pad(ev.endAt.getHours())}:{pad(ev.endAt.getMinutes())}
                    </div>
                  )}
                  {ev.location && durMin >= 45 && (
                    <div style={{ fontSize: 10, opacity: 0.75 }}>📍 {ev.location}</div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

/* Upcoming events list in sidebar */
function UpcomingWidget({ events, onEventClick }) {
  const now  = new Date();
  const week = addDays(now, 7);
  const upcoming = events
    .filter((ev) => !ev.allDay && ev.startAt >= now && ev.startAt <= week)
    .slice(0, 8);
  const upcomingAllDay = events
    .filter((ev) => ev.allDay && ev.startAt >= now && ev.startAt <= week)
    .slice(0, 4);
  const all = [...upcoming, ...upcomingAllDay].sort((a, b) => a.startAt - b.startAt).slice(0, 8);

  return (
    <div className="upcoming-widget">
      <div className="upcoming-title">Upcoming</div>
      {all.length === 0 && (
        <div className="upcoming-empty">No events in the next 7 days.</div>
      )}
      {all.map((ev) => (
        <div key={ev.id} className="upcoming-item" onClick={() => onEventClick(ev)}>
          <div className="upcoming-dot" style={{ background: ev.color }} />
          <div className="upcoming-info">
            <div className="upcoming-ev-title">{ev.title}</div>
            <div className="upcoming-ev-time">
              {ev.allDay
                ? fmtD(ev.startAt.toISOString())
                : `${fmtD(ev.startAt.toISOString())} ${pad(ev.startAt.getHours())}:${pad(ev.startAt.getMinutes())}`
              }
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

// ─── Google Calendar sidebar panel ───────────────────────────────────────────

function GoogleCalendarPanel({ gcal }) {
  const {
    connected, googleEmail, syncing, syncError,
    lastSynced, statusLoading, sync, connect, disconnect,
  } = gcal;
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);

  const fmtTime = (d) => d ? d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';

  if (statusLoading) {
    return (
      <div className="gcal-panel">
        <div className="gcal-panel-title">
          <GoogleIcon />
          Google Calendar
        </div>
        <div style={{ fontSize: 11, color: 'var(--text3)' }}>Checking…</div>
      </div>
    );
  }

  return (
    <>
    <div className="gcal-panel">
      <div className="gcal-panel-title">
        <GoogleIcon />
        Google Calendar
      </div>

      {!connected ? (
        <>
          <p className="gcal-desc">
            Sign in with Google to sync your Google Calendar events here automatically.
          </p>
          <button className="gcal-connect-btn" onClick={connect}>
            <GoogleIcon size={14} />
            Sign in with Google
          </button>
          <p style={{ fontSize: 10, color: 'var(--text3)', marginTop: 6, lineHeight: 1.4 }}>
            Already signed in with Google? Re-sign in above to grant Calendar access.
          </p>
        </>
      ) : (
        <>
          <div className="gcal-connected-row">
            <span className="gcal-dot" />
            <span className="gcal-email">{googleEmail}</span>
          </div>

          {lastSynced && (
            <div className="gcal-last-synced">
              Synced {fmtTime(lastSynced)}
            </div>
          )}

          {syncError && (
            <div className="form-error" style={{ fontSize: 11, marginTop: 4 }}>
              {syncError}
            </div>
          )}

          <div style={{ display: 'flex', gap: 5, marginTop: 8 }}>
            <button
              className="gcal-sync-btn"
              onClick={sync}
              disabled={syncing}
            >
              {syncing ? 'Syncing…' : '↻ Sync now'}
            </button>
            <button
              className="gcal-disconnect-btn"
              onClick={() => setConfirmDisconnect(true)}
            >
              Disconnect
            </button>
          </div>
        </>
      )}
    </div>

    {confirmDisconnect && (
      <ConfirmModal
        title="Disconnect Google Calendar?"
        message="Your Google events will no longer appear in Bordly. You can reconnect at any time."
        confirmLabel="Disconnect"
        danger
        onConfirm={disconnect}
        onCancel={() => setConfirmDisconnect(false)}
      />
    )}
    </>
  );
}

function GoogleIcon({ size = 13 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
      <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
      <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
      <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" fill="#FBBC05"/>
      <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
    </svg>
  );
}

// ─── Main CalendarView ────────────────────────────────────────────────────────

export default function CalendarView({
  workspaceId,
  userId,
  member,
  allMembers,
  tickets,       // tickets for the active team (for task deadline display)
}) {
  const [view,        setView]        = useState('month');
  const [currentDate, setCurrentDate] = useState(() => {
    const d = new Date(); d.setDate(1); d.setHours(0,0,0,0); return d;
  });
  const [dbEvents,    setDbEvents]    = useState([]);
  const [loading,     setLoading]     = useState(true);
  const [filterType,  setFilterType]  = useState('all');
  const [filterUser,  setFilterUser]  = useState('all');
  const [showModal,    setShowModal]    = useState(false);
  const [editEvent,    setEditEvent]    = useState(null);   // null = new
  const [newEventSeed, setNewEventSeed] = useState(null);   // {date, event_type, ...}

  // Derived: compute range to fetch based on view
  const { rangeStart, rangeEnd } = useMemo(() => {
    if (view === 'month') {
      const y = currentDate.getFullYear(), m = currentDate.getMonth();
      return {
        rangeStart: new Date(y, m - 1, 1),
        rangeEnd:   new Date(y, m + 2, 0, 23, 59, 59),
      };
    }
    if (view === 'week') {
      const ws = startOfWeek(currentDate);
      return { rangeStart: ws, rangeEnd: addDays(ws, 6) };
    }
    // day
    const d = new Date(currentDate);
    d.setHours(0,0,0,0);
    return { rangeStart: d, rangeEnd: addDays(d, 1) };
  }, [view, currentDate]);

  // ── Google Calendar integration (declared after rangeStart/rangeEnd)
  const gcal = useGoogleCalendar(userId, workspaceId, rangeStart, rangeEnd);

  // Fetch calendar events from DB
  const fetchEvents = useCallback(async () => {
    if (!workspaceId) return;
    setLoading(true);
    const { data } = await supabase
      .from('calendar_events')
      .select('*')
      .eq('workspace_id', workspaceId)
      .or(`is_private.eq.false,created_by.eq.${userId}`)
      .order('start_at');
    setDbEvents(data || []);
    setLoading(false);
  }, [workspaceId, userId]);

  useEffect(() => { fetchEvents(); }, [fetchEvents]);

  // Real-time subscription
  useEffect(() => {
    if (!workspaceId) return;
    const ch = supabase
      .channel(`cal_events:${workspaceId}`)
      .on('postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'calendar_events', filter: `workspace_id=eq.${workspaceId}` },
        (p) => setDbEvents((prev) => prev.some((e) => e.id === p.new.id) ? prev : [...prev, p.new])
      )
      .on('postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'calendar_events', filter: `workspace_id=eq.${workspaceId}` },
        (p) => setDbEvents((prev) => prev.map((e) => e.id === p.new.id ? p.new : e))
      )
      .on('postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'calendar_events', filter: `workspace_id=eq.${workspaceId}` },
        (p) => setDbEvents((prev) => prev.filter((e) => e.id !== p.old.id))
      )
      .subscribe();
    return () => supabase.removeChannel(ch);
  }, [workspaceId]);

  // Normalize + filter all events in view range (Bordly + Google)
  const allEvents = useMemo(() => {
    let evts = normalizeEvents(dbEvents, tickets || [], rangeStart, rangeEnd);

    // Merge Google Calendar events — skip any already synced to Bordly (matched by gcal_event_id)
    const syncedGcalIds = new Set(dbEvents.map((e) => e.gcal_event_id).filter(Boolean));
    const googleFiltered = gcal.googleEvents.filter(
      (ge) => !syncedGcalIds.has(ge.googleId)
    );
    evts = [...evts, ...googleFiltered];

    if (filterType !== 'all') evts = evts.filter((e) => e.type === filterType || (e.source === 'google' && filterType === 'event'));
    if (filterUser !== 'all') evts = evts.filter((e) => e.createdBy === filterUser || e.source === 'ticket' || e.source === 'google');
    return evts.sort((a, b) => a.startAt - b.startAt);
  }, [dbEvents, tickets, rangeStart, rangeEnd, filterType, filterUser, gcal.googleEvents]);

  // Dates that have events (for mini cal dots — includes Google events)
  const eventDates = useMemo(() => {
    const set = new Set();
    for (const ev of dbEvents) set.add(ev.start_at.slice(0, 10));
    for (const t of (tickets || [])) if (t.due_date) set.add(t.due_date);
    for (const ge of gcal.googleEvents) set.add(isoD(ge.startAt));
    return set;
  }, [dbEvents, tickets, gcal.googleEvents]);

  // ── Navigation
  const navigate = (dir) => {
    setCurrentDate((prev) => {
      const d = new Date(prev);
      if (view === 'month') d.setMonth(d.getMonth() + dir);
      if (view === 'week')  d.setDate(d.getDate() + dir * 7);
      if (view === 'day')   d.setDate(d.getDate() + dir);
      return d;
    });
  };

  const goToday = () => {
    const d = new Date();
    if (view === 'month') { d.setDate(1); d.setHours(0,0,0,0); }
    setCurrentDate(d);
  };

  // ── Title label
  const navTitle = useMemo(() => {
    if (view === 'month') return `${MONTH_NAMES[currentDate.getMonth()]} ${currentDate.getFullYear()}`;
    if (view === 'week') {
      const ws = startOfWeek(currentDate);
      const we = addDays(ws, 6);
      return ws.getMonth() === we.getMonth()
        ? `${MONTH_NAMES[ws.getMonth()]} ${ws.getFullYear()}`
        : `${MONTH_NAMES[ws.getMonth()].slice(0,3)} – ${MONTH_NAMES[we.getMonth()].slice(0,3)} ${we.getFullYear()}`;
    }
    return `${DAY_NAMES_SHORT[currentDate.getDay()]}, ${MONTH_NAMES[currentDate.getMonth()]} ${currentDate.getDate()}`;
  }, [view, currentDate]);

  // ── Open modal
  const openNewEvent = (seed = null) => {
    setEditEvent(null);
    setNewEventSeed(seed);
    setShowModal(true);
  };

  const openEditEvent = (ev) => {
    if (ev.source === 'ticket') return; // tickets are read-only in calendar

    // Google Calendar events → open in Google Calendar tab
    if (ev.source === 'google') {
      const url = ev.htmlLink || `https://calendar.google.com/calendar/r/eventedit?eid=${ev.googleId}`;
      window.open(url, '_blank', 'noopener,noreferrer');
      return;
    }

    // Bordly event — open editor
    const dbEv = dbEvents.find((e) => e.id === (ev._dbId || ev.id));
    setEditEvent(dbEv || ev.raw);
    setNewEventSeed(null);
    setShowModal(true);
  };

  // ── Drag-to-reschedule (month view)
  const handleMonthDrop = useCallback(async (draggedEv, targetDate) => {
    if (!draggedEv || draggedEv.source === 'ticket') return;
    const dbId = draggedEv._dbId || draggedEv.id;
    const dbEv = dbEvents.find((e) => e.id === dbId);
    if (!dbEv || dbEv.created_by !== userId) return;

    const origStart = new Date(dbEv.start_at);
    const origEnd   = new Date(dbEv.end_at);
    const duration  = origEnd - origStart;

    const newStart = new Date(targetDate);
    newStart.setHours(origStart.getHours(), origStart.getMinutes(), 0, 0);
    const newEnd = new Date(newStart.getTime() + duration);

    // Optimistic update
    setDbEvents((prev) => prev.map((e) =>
      e.id === dbId
        ? { ...e, start_at: newStart.toISOString(), end_at: newEnd.toISOString() }
        : e
    ));

    await supabase
      .from('calendar_events')
      .update({ start_at: newStart.toISOString(), end_at: newEnd.toISOString(), updated_at: new Date().toISOString() })
      .eq('id', dbId);
  }, [dbEvents, userId]);

  // ── Mini-cal month navigation
  const handleMiniMonthChange = (dir) => {
    setCurrentDate((prev) => {
      const d = new Date(prev);
      d.setMonth(d.getMonth() + dir);
      return d;
    });
  };

  // ── View change: preserve meaningful date
  const switchView = (v) => {
    setView(v);
    if (v === 'week') {
      setCurrentDate(startOfWeek(currentDate));
    }
  };

  const weekStart = startOfWeek(currentDate);

  return (
    <div className="cal-layout">
      {/* ── Sidebar ── */}
      <aside className="cal-sidebar">
        <MiniCalendar
          currentDate={view === 'month' ? currentDate : new Date(currentDate.getFullYear(), currentDate.getMonth(), 1)}
          selectedDate={currentDate}
          onDateSelect={(d) => {
            setCurrentDate(view === 'month' ? new Date(d.getFullYear(), d.getMonth(), 1) : d);
            if (view === 'month') setView('day');
          }}
          onMonthChange={handleMiniMonthChange}
          eventDates={eventDates}
        />

        {/* Filter by event type */}
        <div>
          <div className="upcoming-title">Event Types</div>
          {FILTER_TYPES.map((ft) => {
            const meta = TYPE_META[ft];
            return (
              <button
                key={ft}
                className={`cal-type-filter${filterType === ft ? ' active' : ''}`}
                onClick={() => setFilterType(ft)}
              >
                {meta && <span className="cal-type-dot" style={{ background: meta.color }} />}
                {ft === 'all' ? 'All events' : meta?.label}
              </button>
            );
          })}
        </div>

        {/* Filter by member (managers/founders see all) */}
        {(member?.is_founder || member?.permission_level === 'manager') && allMembers.length > 1 && (
          <div>
            <div className="upcoming-title">Member</div>
            <button
              className={`cal-type-filter${filterUser === 'all' ? ' active' : ''}`}
              onClick={() => setFilterUser('all')}
            >
              All members
            </button>
            {allMembers.map((m) => (
              <button
                key={m.user_id}
                className={`cal-type-filter${filterUser === m.user_id ? ' active' : ''}`}
                onClick={() => setFilterUser(m.user_id)}
                style={{ gap: 6 }}
              >
                <Avatar
                  name={m.full_name || m.user_id}
                  size={16}
                  color={m.settings?.avatarColor || '#3b82f6'}
                  src={m.settings?.avatar}
                />
                {m.full_name || 'Member'}
              </button>
            ))}
          </div>
        )}

        <UpcomingWidget events={allEvents} onEventClick={openEditEvent} />

        {/* ── Google Calendar panel ── */}
        <GoogleCalendarPanel gcal={gcal} />
      </aside>

      {/* ── Main ── */}
      <div className="cal-main">
        {/* Header */}
        <div className="cal-header">
          <button className="cal-nav-btn" onClick={() => navigate(-1)} title="Previous">
            <IconChevLeft size={14} />
          </button>
          <button className="cal-nav-btn" onClick={() => navigate(1)} title="Next">
            <IconChevRight size={14} />
          </button>
          <button className="cal-today-btn" onClick={goToday}>Today</button>
          <span className="cal-title">{navTitle}</span>
          <div style={{ flex: 1 }} />

          {/* View toggle */}
          <div className="cal-view-tabs">
            {['month', 'week', 'day'].map((v) => (
              <button
                key={v}
                className={`cal-view-tab${view === v ? ' active' : ''}`}
                onClick={() => switchView(v)}
              >
                {v.charAt(0).toUpperCase() + v.slice(1)}
              </button>
            ))}
          </div>

          <button className="btn btn-primary" style={{ marginLeft: 8 }} onClick={() => openNewEvent()}>
            <Plus size={13} /> New Event
          </button>
        </div>

        {/* Content */}
        {loading ? (
          <div className="loading" style={{ flex: 1 }}>
            <div className="spinner" /> Loading calendar…
          </div>
        ) : view === 'month' ? (
          <MonthGrid
            events={allEvents}
            year={currentDate.getFullYear()}
            month={currentDate.getMonth()}
            onCellClick={(date) => openNewEvent({ date })}
            onEventClick={openEditEvent}
            onDrop={handleMonthDrop}
          />
        ) : view === 'week' ? (
          <WeekGrid
            events={allEvents}
            weekStart={weekStart}
            userId={userId}
            onSlotClick={(date) => openNewEvent({ date })}
            onEventClick={openEditEvent}
          />
        ) : (
          <DayGrid
            events={allEvents}
            date={currentDate}
            onSlotClick={(date) => openNewEvent({ date })}
            onEventClick={openEditEvent}
          />
        )}
      </div>

      {/* ── Event Modal ── */}
      {showModal && (
        <EventModal
          event={editEvent}
          initialDate={newEventSeed?.date}
          workspaceId={workspaceId}
          userId={userId}
          members={allMembers}
          tickets={tickets || []}
          onClose={() => setShowModal(false)}
          onSave={(saved) => {
            if (saved) {
              setDbEvents((prev) =>
                prev.some((e) => e.id === saved.id)
                  ? prev.map((e) => e.id === saved.id ? saved : e)
                  : [...prev, saved]
              );
            }
            // Always refetch to guarantee calendar is in sync with DB
            fetchEvents();
          }}
          onDelete={(id) => { setDbEvents((prev) => prev.filter((e) => e.id !== id)); fetchEvents(); }}
        />
      )}
    </div>
  );
}
