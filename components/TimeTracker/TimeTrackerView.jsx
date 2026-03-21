'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { supabase } from '@/lib/supabase';
import { fmtD } from '@/lib/constants';
import Avatar from '@/components/Avatar';
import TimeEntryForm from './TimeEntryForm';
import { fmtMinutes, fmtElapsed } from './TimerButton';
import {
  Plus, Trash,
  IconTimer, IconBarChart, IconBillable, IconTrendUp, IconCalRange, IconEdit2, IconClock
} from '@/components/icons';

// ─── Helpers ────────────────────────────────────────────────────────────────

function startOfWeek(d = new Date()) {
  const day = new Date(d);
  day.setDate(day.getDate() - day.getDay());
  day.setHours(0, 0, 0, 0);
  return day;
}

function formatDateLabel(dateStr) {
  const d = new Date(dateStr + 'T12:00:00');
  const today = new Date(); today.setHours(0,0,0,0);
  const yesterday = new Date(today); yesterday.setDate(yesterday.getDate() - 1);
  if (d.toDateString() === today.toDateString())     return 'Today';
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

function groupByDate(entries) {
  const map = {};
  for (const e of entries) {
    const key = e.date;
    if (!map[key]) map[key] = [];
    map[key].push(e);
  }
  return Object.entries(map).sort(([a], [b]) => b.localeCompare(a));
}

// ─── Analytics Panel ─────────────────────────────────────────────────────────

function AnalyticsPanel({ entries, tickets, allMembers }) {
  const weekStart = startOfWeek();
  const weekEntries = entries.filter(e => new Date(e.date) >= weekStart && !e.is_running);

  const totalWeek   = weekEntries.reduce((s, e) => s + (e.duration_minutes || 0), 0);
  const billable    = weekEntries.filter(e => e.is_billable).reduce((s, e) => s + (e.duration_minutes || 0), 0);
  const nonBillable = totalWeek - billable;
  const billPct     = totalWeek > 0 ? Math.round((billable / totalWeek) * 100) : 0;

  // Time by ticket
  const byTicket = {};
  for (const e of weekEntries) {
    const key = e.ticket_id ? String(e.ticket_id) : '__no_ticket__';
    byTicket[key] = (byTicket[key] || 0) + (e.duration_minutes || 0);
  }
  const ticketRows = Object.entries(byTicket)
    .map(([id, mins]) => {
      const t = tickets.find(t => String(t.id) === id);
      return { id, label: t ? `#${String(id).slice(-4)} ${t.title}` : 'Unlinked', mins };
    })
    .sort((a, b) => b.mins - a.mins)
    .slice(0, 6);
  const maxTicketMins = Math.max(...ticketRows.map(r => r.mins), 1);

  // Time by day (last 7 days)
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(); d.setDate(d.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    const dayMins = entries.filter(e => e.date === key && !e.is_running)
      .reduce((s, e) => s + (e.duration_minutes || 0), 0);
    days.push({ key, label: d.toLocaleDateString('en-US', { weekday: 'short' }), mins: dayMins });
  }
  const maxDayMins = Math.max(...days.map(d => d.mins), 1);

  return (
    <div className="tt-analytics">
      {/* This Week Summary */}
      <div className="tt-chart-card" style={{ gridColumn: 'span 2' }}>
        <div className="tt-chart-title">This Week</div>
        <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap' }}>
          <div>
            <div style={{ fontSize: 28, fontWeight: 700, fontFamily: 'var(--mono)', letterSpacing: '-.03em', color: 'var(--text)' }}>
              {fmtMinutes(totalWeek)}
            </div>
            <div style={{ fontSize: 11, color: 'var(--text3)', marginTop: 2 }}>Total logged</div>
          </div>
          <div>
            <div style={{ fontSize: 28, fontWeight: 700, fontFamily: 'var(--mono)', letterSpacing: '-.03em', color: 'var(--green)' }}>
              {billPct}%
            </div>
            <div style={{ fontSize: 11, color: 'var(--text3)', marginTop: 2 }}>Billable</div>
          </div>
          <div>
            <div style={{ fontSize: 28, fontWeight: 700, fontFamily: 'var(--mono)', letterSpacing: '-.03em', color: 'var(--text)' }}>
              {fmtMinutes(totalWeek / Math.max(weekEntries.length, 1))}
            </div>
            <div style={{ fontSize: 11, color: 'var(--text3)', marginTop: 2 }}>Avg per session</div>
          </div>
        </div>
      </div>

      {/* Daily Focus (bar chart) */}
      <div className="tt-chart-card">
        <div className="tt-chart-title">Daily Focus — Last 7 Days</div>
        <div className="tt-chart-bars">
          {days.map(d => (
            <div key={d.key} className="tt-bar-row">
              <span className="tt-bar-label">{d.label}</span>
              <div className="tt-bar-track">
                <div className="tt-bar-fill" style={{ width: `${(d.mins / maxDayMins) * 100}%` }} />
              </div>
              <span className="tt-bar-val">{d.mins > 0 ? fmtMinutes(d.mins) : '—'}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Time by Ticket */}
      <div className="tt-chart-card">
        <div className="tt-chart-title">Time by Ticket (this week)</div>
        {ticketRows.length === 0 ? (
          <div style={{ fontSize: 12, color: 'var(--text3)' }}>No time logged this week.</div>
        ) : (
          <div className="tt-chart-bars">
            {ticketRows.map(r => (
              <div key={r.id} className="tt-bar-row">
                <span className="tt-bar-label" title={r.label}>{r.label}</span>
                <div className="tt-bar-track">
                  <div className="tt-bar-fill" style={{ width: `${(r.mins / maxTicketMins) * 100}%` }} />
                </div>
                <span className="tt-bar-val">{fmtMinutes(r.mins)}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Billable Split */}
      <div className="tt-chart-card">
        <div className="tt-chart-title">Billable Split (this week)</div>
        <div className="tt-pie-row">
          <div className="tt-pie-dot" style={{ background: 'var(--green)' }} />
          <span className="tt-pie-label">Billable</span>
          <span className="tt-pie-pct">{fmtMinutes(billable)}</span>
        </div>
        <div className="tt-pie-row">
          <div className="tt-pie-dot" style={{ background: 'var(--border2)' }} />
          <span className="tt-pie-label">Non-billable</span>
          <span className="tt-pie-pct">{fmtMinutes(nonBillable)}</span>
        </div>
        {/* Simple inline visual bar */}
        <div style={{ marginTop: 10, height: 10, borderRadius: 5, background: 'var(--border)', overflow: 'hidden', display: 'flex' }}>
          <div style={{ width: `${billPct}%`, background: 'var(--green)', transition: 'width .4s' }} />
        </div>
        <div style={{ marginTop: 4, fontSize: 10, color: 'var(--text3)', display: 'flex', justifyContent: 'space-between' }}>
          <span>{billPct}% billable</span>
          <span>{100 - billPct}% non-billable</span>
        </div>
      </div>
    </div>
  );
}

// ─── Team Timesheet ──────────────────────────────────────────────────────────

function TeamTimesheet({ workspaceId, allMembers, tickets, member }) {
  const [entries,   setEntries]   = useState([]);
  const [loading,   setLoading]   = useState(true);
  const [dateFrom,  setDateFrom]  = useState(() => startOfWeek().toISOString().slice(0, 10));
  const [dateTo,    setDateTo]    = useState(() => new Date().toISOString().slice(0, 10));
  const [filterUid, setFilterUid] = useState('');

  const isAdmin = member?.is_founder
    || member?.permission_level === 'manager'
    || member?.role === 'admin' || member?.role === 'manager';

  const loadEntries = useCallback(async () => {
    setLoading(true);
    let q = supabase
      .from('time_entries')
      .select('*')
      .eq('workspace_id', workspaceId)
      .eq('is_running', false)
      .gte('date', dateFrom)
      .lte('date', dateTo)
      .order('date', { ascending: false });
    if (filterUid) q = q.eq('user_id', filterUid);
    const { data } = await q;
    setEntries(data || []);
    setLoading(false);
  }, [workspaceId, dateFrom, dateTo, filterUid]);

  useEffect(() => { loadEntries(); }, [loadEntries]);

  // Aggregate by user
  const byUser = useMemo(() => {
    const map = {};
    for (const e of entries) {
      if (!map[e.user_id]) map[e.user_id] = { total: 0, billable: 0, count: 0 };
      map[e.user_id].total    += e.duration_minutes || 0;
      map[e.user_id].billable += e.is_billable ? (e.duration_minutes || 0) : 0;
      map[e.user_id].count    += 1;
    }
    return map;
  }, [entries]);

  const grandTotal = Object.values(byUser).reduce((s, u) => s + u.total, 0);
  const maxUserMins = Math.max(...Object.values(byUser).map(u => u.total), 1);

  const memberRows = allMembers
    .filter(m => byUser[m.user_id])
    .sort((a, b) => (byUser[b.user_id]?.total || 0) - (byUser[a.user_id]?.total || 0));

  if (!isAdmin) {
    return (
      <div className="tt-empty">
        <div className="tt-empty-icon"><IconBarChart size={40} /></div>
        <div className="tt-empty-text">Team Reporting</div>
        <div className="tt-empty-sub">Only managers and admins can view team time data.</div>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
      {/* Filters */}
      <div className="tt-topbar" style={{ borderBottom: '1px solid var(--border)' }}>
        <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--text3)' }}>Date range:</span>
        <input type="date" className="tt-filter-input" value={dateFrom} onChange={e => setDateFrom(e.target.value)} />
        <span style={{ fontSize: 12, color: 'var(--text3)' }}>to</span>
        <input type="date" className="tt-filter-input" value={dateTo} onChange={e => setDateTo(e.target.value)} />
        <select className="tt-filter-select" value={filterUid} onChange={e => setFilterUid(e.target.value)}>
          <option value="">All members</option>
          {allMembers.map(m => <option key={m.user_id} value={m.user_id}>{m.full_name}</option>)}
        </select>
        <button className="tt-add-btn" onClick={loadEntries} style={{ background: 'var(--surface2)', color: 'var(--text)', border: '1px solid var(--border)' }}>
          Refresh
        </button>
      </div>

      <div style={{ flex: 1, overflow: 'auto', padding: '16px 20px' }}>
        {loading ? (
          <div className="tt-empty"><div style={{ color: 'var(--text3)', fontSize: 13 }}>Loading…</div></div>
        ) : entries.length === 0 ? (
          <div className="tt-empty">
            <div className="tt-empty-icon"><IconTimer size={40} /></div>
            <div className="tt-empty-text">No time logged in this period.</div>
            <div className="tt-empty-sub">Adjust the date range or filters above.</div>
          </div>
        ) : (
          <>
            {/* Summary table by member */}
            <div style={{ marginBottom: 24 }}>
              <div style={{ fontSize: 11, fontWeight: 600, letterSpacing: '.07em', textTransform: 'uppercase', color: 'var(--text3)', marginBottom: 10 }}>
                By Team Member
              </div>
              <table className="tts-table">
                <thead>
                  <tr>
                    <th>Member</th>
                    <th>Sessions</th>
                    <th>Total</th>
                    <th>Billable</th>
                    <th className="tts-bar-cell">Distribution</th>
                  </tr>
                </thead>
                <tbody>
                  {memberRows.map(m => {
                    const u = byUser[m.user_id];
                    const billPct = u.total > 0 ? Math.round((u.billable / u.total) * 100) : 0;
                    return (
                      <tr key={m.user_id}>
                        <td>
                          <div className="tts-user-cell">
                            <Avatar
                              name={m.full_name}
                              color={m.settings?.avatarColor || '#3b82f6'}
                              src={m.settings?.avatar || null}
                              size={24}
                            />
                            <span style={{ fontSize: 13, fontWeight: 500 }}>{m.full_name}</span>
                          </div>
                        </td>
                        <td>{u.count}</td>
                        <td style={{ fontFamily: 'var(--mono)', fontWeight: 600 }}>{fmtMinutes(u.total)}</td>
                        <td style={{ color: 'var(--green)', fontWeight: 500 }}>{billPct}%</td>
                        <td className="tts-bar-cell">
                          <div className="tts-bar-wrap">
                            <div className="tts-bar-fill" style={{ width: `${(u.total / maxUserMins) * 100}%` }} />
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  <tr className="tts-total-row">
                    <td>Total</td>
                    <td>{entries.length}</td>
                    <td style={{ fontFamily: 'var(--mono)' }}>{fmtMinutes(grandTotal)}</td>
                    <td>—</td>
                    <td className="tts-bar-cell" />
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Detailed entry list */}
            <div style={{ fontSize: 11, fontWeight: 600, letterSpacing: '.07em', textTransform: 'uppercase', color: 'var(--text3)', marginBottom: 10 }}>
              All Entries
            </div>
            {groupByDate(entries).map(([date, dayEntries]) => {
              const dayTotal = dayEntries.reduce((s, e) => s + (e.duration_minutes || 0), 0);
              return (
                <div key={date} className="tt-day-group">
                  <div className="tt-day-label">
                    {formatDateLabel(date)}
                    <span className="tt-day-total">{fmtMinutes(dayTotal)}</span>
                  </div>
                  {dayEntries.map(e => {
                    const m = allMembers.find(m => m.user_id === e.user_id);
                    const t = tickets.find(t => String(t.id) === String(e.ticket_id));
                    return (
                      <div key={e.id} className="tt-entry">
                        <Avatar
                          name={m?.full_name || '?'}
                          color={m?.settings?.avatarColor || '#94a3b8'}
                          src={m?.settings?.avatar || null}
                          size={22}
                        />
                        <div className="tt-entry-info">
                          <div className="tt-entry-desc">{e.description || <em style={{ color: 'var(--text3)' }}>No description</em>}</div>
                          <div className="tt-entry-meta">
                            <span>{m?.full_name || 'Unknown'}</span>
                            {t && <span className="tt-entry-ticket">#{String(t.id).slice(-4)} {t.title}</span>}
                            {e.notes && <span>· {e.notes}</span>}
                          </div>
                        </div>
                        <span className={`tt-entry-billable${e.is_billable ? '' : ' non'}`}>
                          {e.is_billable ? '$ Billable' : 'Non-bill.'}
                        </span>
                        <span className="tt-entry-duration">{fmtMinutes(e.duration_minutes)}</span>
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </>
        )}
      </div>
    </div>
  );
}

// ─── Personal Timesheet ───────────────────────────────────────────────────────

function PersonalTimesheet({ entries, setEntries, loading, tickets, workspaceId, userId, activeTimer, onTimerStop }) {
  const [editEntry,  setEditEntry]  = useState(null);   // null = no modal, 'new' = new entry form, {obj} = edit
  const [billFilter, setBillFilter] = useState('all');  // 'all' | 'billable' | 'non'
  const [dateFrom,   setDateFrom]   = useState('');
  const [dateTo,     setDateTo]     = useState('');
  const [elapsed,    setElapsed]    = useState(0);

  // Live elapsed for the active timer (if any)
  useEffect(() => {
    if (!activeTimer?.is_running || !activeTimer?.started_at) { setElapsed(0); return; }
    const calc = () => setElapsed((Date.now() - new Date(activeTimer.started_at).getTime()) / 1000);
    calc();
    const iv = setInterval(calc, 1000);
    return () => clearInterval(iv);
  }, [activeTimer]);

  const filtered = useMemo(() => {
    let list = entries.filter(e => !e.is_running || e.id === activeTimer?.id);
    if (billFilter === 'billable')  list = list.filter(e => e.is_billable);
    if (billFilter === 'non')       list = list.filter(e => !e.is_billable);
    if (dateFrom) list = list.filter(e => e.date >= dateFrom);
    if (dateTo)   list = list.filter(e => e.date <= dateTo);
    return list;
  }, [entries, billFilter, dateFrom, dateTo, activeTimer]);

  const grouped = useMemo(() => groupByDate(filtered), [filtered]);

  // Stats
  const weekStart = startOfWeek();
  const weekEntries = entries.filter(e => new Date(e.date) >= weekStart && !e.is_running);
  const weekTotal   = weekEntries.reduce((s, e) => s + (e.duration_minutes || 0), 0);
  const todayStr    = new Date().toISOString().slice(0, 10);
  const todayTotal  = entries.filter(e => e.date === todayStr && !e.is_running)
                            .reduce((s, e) => s + (e.duration_minutes || 0), 0);
  const billTotal   = weekEntries.filter(e => e.is_billable).reduce((s, e) => s + (e.duration_minutes || 0), 0);

  const handleSave = (savedEntry) => {
    setEntries(prev => {
      const idx = prev.findIndex(e => e.id === savedEntry.id);
      if (idx >= 0) return prev.map(e => e.id === savedEntry.id ? savedEntry : e);
      return [savedEntry, ...prev];
    });
  };

  const handleDelete = (id) => {
    setEntries(prev => prev.filter(e => e.id !== id));
  };

  const handleStopRunning = async (e) => {
    e.stopPropagation();
    if (!activeTimer?.id) return;
    const now = new Date().toISOString();
    const durationMins = elapsed / 60;
    const { data } = await supabase
      .from('time_entries')
      .update({ is_running: false, ended_at: now, duration_minutes: Math.max(0.01, durationMins), updated_at: now })
      .eq('id', activeTimer.id)
      .select()
      .single();
    onTimerStop?.(data || { ...activeTimer, is_running: false, duration_minutes: durationMins });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
      {/* Stats row */}
      <div className="tt-stats">
        {activeTimer?.is_running && (
          <div className="tt-stat-card running">
            <div className="tt-stat-label">Active Timer</div>
            <div className="tt-stat-value">{fmtElapsed(elapsed)}</div>
            <div className="tt-stat-sub">
              {activeTimer.description || 'Running…'}
              <button onClick={handleStopRunning} style={{ marginLeft: 8, fontSize: 10, color: 'var(--red)', background: 'none', border: 'none', cursor: 'pointer', fontWeight: 600 }}>
                Stop
              </button>
            </div>
          </div>
        )}
        <div className="tt-stat-card">
          <div className="tt-stat-label">Today</div>
          <div className="tt-stat-value">{fmtMinutes(todayTotal)}</div>
          <div className="tt-stat-sub">{entries.filter(e => e.date === todayStr && !e.is_running).length} entries</div>
        </div>
        <div className="tt-stat-card">
          <div className="tt-stat-label">This Week</div>
          <div className="tt-stat-value">{fmtMinutes(weekTotal)}</div>
          <div className="tt-stat-sub">{weekEntries.length} sessions</div>
        </div>
        <div className="tt-stat-card">
          <div className="tt-stat-label">Billable (week)</div>
          <div className="tt-stat-value">{fmtMinutes(billTotal)}</div>
          <div className="tt-stat-sub">
            {weekTotal > 0 ? `${Math.round((billTotal / weekTotal) * 100)}% of total` : '—'}
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="tt-topbar" style={{ paddingTop: 10 }}>
        <select className="tt-filter-select" value={billFilter} onChange={e => setBillFilter(e.target.value)}>
          <option value="all">All entries</option>
          <option value="billable">Billable only</option>
          <option value="non">Non-billable only</option>
        </select>
        <input type="date" className="tt-filter-input" value={dateFrom} onChange={e => setDateFrom(e.target.value)} placeholder="From" />
        <input type="date" className="tt-filter-input" value={dateTo} onChange={e => setDateTo(e.target.value)} placeholder="To" />
        {(dateFrom || dateTo || billFilter !== 'all') && (
          <button
            style={{ fontSize: 11, color: 'var(--text3)', background: 'none', border: 'none', cursor: 'pointer', fontWeight: 500 }}
            onClick={() => { setBillFilter('all'); setDateFrom(''); setDateTo(''); }}
          >
            Clear
          </button>
        )}
        <div style={{ flex: 1 }} />
        <button className="tt-add-btn" onClick={() => setEditEntry('new')}>
          <Plus /> Log Time
        </button>
      </div>

      {/* Entry list */}
      <div className="tt-body">
        {loading ? (
          <div className="tt-empty" style={{ marginTop: 40 }}>
            <div style={{ color: 'var(--text3)', fontSize: 13 }}>Loading entries…</div>
          </div>
        ) : filtered.length === 0 ? (
          <div className="tt-empty" style={{ marginTop: 40 }}>
            <div className="tt-empty-icon"><IconTimer size={44} /></div>
            <div className="tt-empty-text">No time logged yet</div>
            <div className="tt-empty-sub">Start a timer from any ticket or log time manually.</div>
            <button className="tt-add-btn" style={{ marginTop: 8 }} onClick={() => setEditEntry('new')}>
              <Plus /> Log Time
            </button>
          </div>
        ) : (
          grouped.map(([date, dayEntries]) => {
            const dayCompleted = dayEntries.filter(e => !e.is_running);
            const dayTotal = dayCompleted.reduce((s, e) => s + (e.duration_minutes || 0), 0);
            return (
              <div key={date} className="tt-day-group">
                <div className="tt-day-label">
                  {formatDateLabel(date)}
                  {dayTotal > 0 && <span className="tt-day-total">{fmtMinutes(dayTotal)}</span>}
                </div>
                {dayEntries.map(e => {
                  const t = tickets.find(t => String(t.id) === String(e.ticket_id));
                  const isRunning = e.id === activeTimer?.id && activeTimer?.is_running;
                  return (
                    <div key={e.id} className={`tt-entry${isRunning ? ' tt-entry-running' : ''}`}>
                      <div className={`tt-entry-dot${isRunning ? ' running' : ''}`} />
                      <div className="tt-entry-info">
                        <div className="tt-entry-desc">
                          {e.description || <em style={{ color: 'var(--text3)' }}>No description</em>}
                        </div>
                        <div className="tt-entry-meta">
                          {t && <span className="tt-entry-ticket">#{String(t.id).slice(-4).toUpperCase()} {t.title}</span>}
                          {e.notes && <span title={e.notes}>· {e.notes.slice(0, 50)}{e.notes.length > 50 ? '…' : ''}</span>}
                          {!t && !e.notes && <span>Personal log</span>}
                        </div>
                      </div>
                      <span className={`tt-entry-billable${e.is_billable ? '' : ' non'}`}>
                        {e.is_billable ? '$ Bill.' : 'Non'}
                      </span>
                      <span className={`tt-entry-duration${isRunning ? ' running' : ''}`}>
                        {isRunning ? fmtElapsed(elapsed) : fmtMinutes(e.duration_minutes)}
                      </span>
                      {!isRunning && (
                        <div className="tt-entry-actions">
                          <button className="tt-entry-btn" title="Edit" onClick={() => setEditEntry(e)}>
                            <IconEdit2 size={12} />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            );
          })
        )}
      </div>

      {/* Entry form modal */}
      {editEntry && (
        <TimeEntryForm
          entry={editEntry === 'new' ? null : editEntry}
          workspaceId={workspaceId}
          userId={userId}
          tickets={tickets}
          onSave={handleSave}
          onDelete={handleDelete}
          onClose={() => setEditEntry(null)}
        />
      )}
    </div>
  );
}

// ─── Billing Panel ───────────────────────────────────────────────────────────

function BillingPanel({ workspaceId, allMembers, tickets, member }) {
  const [entries,   setEntries]   = useState([]);
  const [loading,   setLoading]   = useState(true);
  const [paying,    setPaying]    = useState(null);
  const [showPaid,  setShowPaid]  = useState(false);
  const [dateFrom,  setDateFrom]  = useState('');
  const [dateTo,    setDateTo]    = useState('');
  const [filterUid, setFilterUid] = useState('');

  const isAdmin = member?.is_founder
    || member?.permission_level === 'manager';

  const load = useCallback(async () => {
    setLoading(true);
    let q = supabase
      .from('time_entries')
      .select('*')
      .eq('workspace_id', workspaceId)
      .eq('is_billable', true)
      .eq('is_running', false)
      .order('date', { ascending: false });
    if (!showPaid) q = q.eq('is_paid', false);
    if (dateFrom)  q = q.gte('date', dateFrom);
    if (dateTo)    q = q.lte('date', dateTo);
    if (filterUid) q = q.eq('user_id', filterUid);
    const { data } = await q;
    setEntries(data || []);
    setLoading(false);
  }, [workspaceId, showPaid, dateFrom, dateTo, filterUid]);

  useEffect(() => { if (isAdmin) load(); }, [load, isAdmin]);

  const markPaid = async (entry) => {
    setPaying(entry.id);
    const now = new Date().toISOString();
    const { data } = await supabase
      .from('time_entries')
      .update({ is_paid: true, paid_at: now, paid_by: member?.user_id ?? null })
      .eq('id', entry.id)
      .select()
      .single();
    if (data) setEntries(prev => showPaid
      ? prev.map(e => e.id === data.id ? data : e)
      : prev.filter(e => e.id !== data.id)
    );
    setPaying(null);
  };

  const markUnpaid = async (entry) => {
    setPaying(entry.id);
    const { data } = await supabase
      .from('time_entries')
      .update({ is_paid: false, paid_at: null, paid_by: null })
      .eq('id', entry.id)
      .select()
      .single();
    if (data) setEntries(prev => prev.map(e => e.id === data.id ? data : e));
    setPaying(null);
  };

  if (!isAdmin) {
    return (
      <div className="tt-empty">
        <div className="tt-empty-icon"><IconBillable size={40} /></div>
        <div className="tt-empty-text">Billing</div>
        <div className="tt-empty-sub">Only managers and founders can view billing data.</div>
      </div>
    );
  }

  // Totals
  const totalAmount = entries.reduce((s, e) => {
    const hrs = (e.duration_minutes || 0) / 60;
    return s + (e.hourly_rate ? hrs * e.hourly_rate : 0);
  }, 0);
  const totalHours = entries.reduce((s, e) => s + (e.duration_minutes || 0), 0) / 60;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
      {/* Filters */}
      <div className="tt-topbar" style={{ borderBottom: '1px solid var(--border)', flexWrap: 'wrap', gap: 6 }}>
        <select className="tt-filter-select" value={filterUid} onChange={e => setFilterUid(e.target.value)}>
          <option value="">All members</option>
          {allMembers.map(m => <option key={m.user_id} value={m.user_id}>{m.full_name}</option>)}
        </select>
        <input type="date" className="tt-filter-input" value={dateFrom} onChange={e => setDateFrom(e.target.value)} />
        <span style={{ fontSize: 12, color: 'var(--text3)' }}>to</span>
        <input type="date" className="tt-filter-input" value={dateTo} onChange={e => setDateTo(e.target.value)} />
        <label className="bill-toggle-label">
          <input type="checkbox" checked={showPaid} onChange={e => setShowPaid(e.target.checked)} />
          Show paid
        </label>
        <button className="tt-add-btn" onClick={load} style={{ background: 'var(--surface2)', color: 'var(--text)', border: '1px solid var(--border)' }}>
          Refresh
        </button>
      </div>

      {/* Summary bar */}
      {!loading && entries.length > 0 && (
        <div className="bill-summary-bar">
          <div className="bill-summary-item">
            <span className="bill-summary-label">Entries</span>
            <span className="bill-summary-val">{entries.length}</span>
          </div>
          <div className="bill-summary-item">
            <span className="bill-summary-label">Hours</span>
            <span className="bill-summary-val">{totalHours.toFixed(1)}h</span>
          </div>
          <div className="bill-summary-item">
            <span className="bill-summary-label">Total Amount</span>
            <span className="bill-summary-val bill-amount">${totalAmount.toFixed(2)}</span>
          </div>
          <div className="bill-summary-item">
            <span className="bill-summary-label">Without rate</span>
            <span className="bill-summary-val">{entries.filter(e => !e.hourly_rate).length} entries</span>
          </div>
        </div>
      )}

      <div style={{ flex: 1, overflow: 'auto', padding: '0 20px 20px' }}>
        {loading ? (
          <div className="tt-empty"><div style={{ color: 'var(--text3)', fontSize: 13 }}>Loading…</div></div>
        ) : entries.length === 0 ? (
          <div className="tt-empty" style={{ marginTop: 40 }}>
            <div className="tt-empty-icon"><IconBillable size={40} /></div>
            <div className="tt-empty-text">{showPaid ? 'No billable entries found.' : 'No unpaid billable entries.'}</div>
            <div className="tt-empty-sub">Billable time entries with rates will appear here.</div>
          </div>
        ) : (
          <table className="bill-table">
            <thead>
              <tr>
                <th>Member</th>
                <th>Description</th>
                <th>Date</th>
                <th>Hours</th>
                <th>Rate</th>
                <th>Amount</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {entries.map(e => {
                const m = allMembers.find(m => m.user_id === e.user_id);
                const hrs = (e.duration_minutes || 0) / 60;
                const amount = e.hourly_rate ? hrs * e.hourly_rate : null;
                return (
                  <tr key={e.id} className={e.is_paid ? 'bill-row-paid' : ''}>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <Avatar
                          name={m?.full_name || '?'}
                          color={m?.settings?.avatarColor || '#94a3b8'}
                          src={m?.settings?.avatar || null}
                          size={22}
                        />
                        <span style={{ fontSize: 12, fontWeight: 500 }}>{m?.full_name || 'Unknown'}</span>
                      </div>
                    </td>
                    <td style={{ fontSize: 12, maxWidth: 180, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {e.description || <em style={{ color: 'var(--text3)' }}>No description</em>}
                    </td>
                    <td style={{ fontSize: 11, fontFamily: 'var(--mono)', color: 'var(--text3)', whiteSpace: 'nowrap' }}>{fmtD(e.date)}</td>
                    <td style={{ fontFamily: 'var(--mono)', fontSize: 12 }}>{hrs.toFixed(2)}h</td>
                    <td style={{ fontFamily: 'var(--mono)', fontSize: 12, color: 'var(--text2)' }}>
                      {e.hourly_rate ? `$${e.hourly_rate}/hr` : <span style={{ color: 'var(--text3)' }}>—</span>}
                    </td>
                    <td style={{ fontFamily: 'var(--mono)', fontSize: 13, fontWeight: 700, color: amount ? '#16a34a' : 'var(--text3)' }}>
                      {amount != null ? `$${amount.toFixed(2)}` : '—'}
                    </td>
                    <td>
                      {e.is_paid
                        ? <span className="bill-badge paid">Paid</span>
                        : <span className="bill-badge unpaid">Unpaid</span>
                      }
                    </td>
                    <td>
                      <button
                        className={`bill-action-btn${e.is_paid ? ' unmark' : ' pay'}`}
                        disabled={paying === e.id}
                        onClick={() => e.is_paid ? markUnpaid(e) : markPaid(e)}
                        title={e.is_paid ? 'Mark as unpaid' : 'Mark as paid'}
                      >
                        {paying === e.id ? '…' : e.is_paid ? 'Unmark' : 'Mark Paid'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

// ─── Root Export ──────────────────────────────────────────────────────────────

/**
 * TimeTrackerView — main time tracking page.
 * Props passed from AppShell:
 *   workspaceId, userId, member, allMembers, tickets,
 *   activeTimer, onTimerStart, onTimerStop,
 *   timeEntries, setTimeEntries, timeLoading
 */
export default function TimeTrackerView({
  workspaceId,
  userId,
  member,
  allMembers = [],
  tickets = [],
  activeTimer,
  onTimerStart,
  onTimerStop,
  timeEntries,
  setTimeEntries,
  timeLoading,
}) {
  const [tab, setTab] = useState('personal'); // 'personal' | 'analytics' | 'team' | 'billing'
  const isAdmin = member?.is_founder || member?.permission_level === 'manager';

  return (
    <div className="tt-layout">
      <div className="tt-main">
        {/* Top bar */}
        <div className="tt-topbar">
          <span className="tt-title"><IconTimer size={16} style={{ marginRight: 6 }} />Time</span>
          <div className="tt-tabs">
            <button className={`tt-tab${tab === 'personal' ? ' active' : ''}`} onClick={() => setTab('personal')}>
              My Timesheet
            </button>
            <button className={`tt-tab${tab === 'analytics' ? ' active' : ''}`} onClick={() => setTab('analytics')}>
              Analytics
            </button>
            <button className={`tt-tab${tab === 'team' ? ' active' : ''}`} onClick={() => setTab('team')}>
              Team Report
            </button>
            {isAdmin && (
              <button className={`tt-tab${tab === 'billing' ? ' active' : ''}`} onClick={() => setTab('billing')}>
                Billing
              </button>
            )}
          </div>
        </div>

        {/* Tab content */}
        {tab === 'personal' && (
          <PersonalTimesheet
            entries={timeEntries}
            setEntries={setTimeEntries}
            loading={timeLoading}
            tickets={tickets}
            workspaceId={workspaceId}
            userId={userId}
            activeTimer={activeTimer}
            onTimerStop={onTimerStop}
          />
        )}
        {tab === 'analytics' && (
          <AnalyticsPanel
            entries={timeEntries}
            tickets={tickets}
            allMembers={allMembers}
          />
        )}
        {tab === 'team' && (
          <TeamTimesheet
            workspaceId={workspaceId}
            allMembers={allMembers}
            tickets={tickets}
            member={member}
          />
        )}
        {tab === 'billing' && isAdmin && (
          <BillingPanel
            workspaceId={workspaceId}
            allMembers={allMembers}
            tickets={tickets}
            member={member}
          />
        )}
      </div>
    </div>
  );
}
