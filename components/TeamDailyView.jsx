'use client';
import { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import Avatar from '@/components/Avatar';
import { IconMailbox } from '@/components/icons';

const fmtDate = (d) => {
  if (!d) return '';
  const dt = new Date(d + 'T12:00:00');
  return dt.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
};
const fmtMin = (m) => {
  if (!m) return null;
  const h = Math.floor(m / 60), mins = m % 60;
  if (h && mins) return `${h}h ${mins}m`;
  if (h)         return `${h}h`;
  return `${mins}m`;
};

const LAST_7 = () => {
  const dates = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    dates.push(d.toISOString().slice(0, 10));
  }
  return dates;
};

const PRI_COLOR = { high: '#ef4444', medium: '#f59e0b', low: '#22c55e' };

export default function TeamDailyView({ user, workspaceId, member, allMembers }) {
  const [summaries,   setSummaries]   = useState([]);
  const [loading,     setLoading]     = useState(true);
  const [filterDate,  setFilterDate]  = useState(new Date().toISOString().slice(0, 10));
  const [activeCard,  setActiveCard]  = useState(null); // expanded card id

  const canView = member?.is_founder || member?.permission_level === 'manager';

  useEffect(() => {
    if (!workspaceId || !canView) return;
    loadSummaries();
  }, [workspaceId, filterDate]);

  async function loadSummaries() {
    setLoading(true);
    setActiveCard(null);
    const { data } = await supabase
      .from('daily_summaries')
      .select('*')
      .eq('workspace_id', workspaceId)
      .eq('date', filterDate)
      .order('created_at', { ascending: false });
    setSummaries(data || []);
    setLoading(false);
  }

  function getMember(userId) {
    return allMembers.find((m) => m.user_id === userId);
  }

  if (!canView) {
    return (
      <div className="tda-lock">
        <span style={{ fontSize: 40 }}>🔒</span>
        <div className="tda-lock-title">Managers &amp; founders only</div>
        <div className="tda-lock-sub">You don't have permission to view team activity.</div>
      </div>
    );
  }

  const last7 = LAST_7();
  const today = new Date().toISOString().slice(0, 10);
  const isToday = filterDate === today;

  // Aggregate stats
  const totalTasks   = summaries.reduce((a, s) => a + (s.completed_tasks?.length || 0) + (s.manual_entries?.length || 0), 0);
  const totalFocusMn = summaries.reduce((a, s) => a + (s.focus_minutes || 0), 0);
  const withReflect  = summaries.filter((s) => s.reflection).length;

  return (
    <div className="tda-wrap">

      {/* ── Page header ── */}
      <div className="tda-page-header">
        <div className="tda-page-title-row">
          <div>
            <h2 className="tda-title">Team Daily Activity</h2>
            <div className="tda-sub">
              {isToday ? "What your team accomplished today" : `Summaries for ${fmtDate(filterDate)}`}
            </div>
          </div>
        </div>

        {/* Date strip */}
        <div className="tda-date-strip">
          {last7.map((d) => (
            <button
              key={d}
              className={`tda-date-btn${filterDate === d ? ' active' : ''}`}
              onClick={() => setFilterDate(d)}
            >
              {d === today ? 'Today' : fmtDate(d)}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="tda-loading"><div className="spinner" /> Loading…</div>
      ) : summaries.length === 0 ? (
        <div className="tda-empty">
          <div className="tda-empty-icon"><IconMailbox size={52} /></div>
          <div className="tda-empty-title">No wrap-ups for {fmtDate(filterDate)}</div>
          <div className="tda-empty-sub">Team members haven't submitted a wrap-up for this day yet.</div>
        </div>
      ) : (
        <>
          {/* ── Summary stats bar ── */}
          <div className="tda-stats-bar">
            <div className="tda-stat">
              <div className="tda-stat-val">{summaries.length}</div>
              <div className="tda-stat-label">Members submitted</div>
            </div>
            <div className="tda-stat-divider" />
            <div className="tda-stat">
              <div className="tda-stat-val">{totalTasks}</div>
              <div className="tda-stat-label">Tasks completed</div>
            </div>
            <div className="tda-stat-divider" />
            <div className="tda-stat">
              <div className="tda-stat-val">{fmtMin(totalFocusMn) || '—'}</div>
              <div className="tda-stat-label">Total focus time</div>
            </div>
            <div className="tda-stat-divider" />
            <div className="tda-stat">
              <div className="tda-stat-val">{withReflect}</div>
              <div className="tda-stat-label">Left a reflection</div>
            </div>
          </div>

          {/* ── Member grid ── */}
          <div className="tda-grid">
            {summaries.map((s) => {
              const m           = getMember(s.user_id);
              const tasks       = [...(s.completed_tasks || []), ...(s.manual_entries || []).map((e) => ({ text: e }))];
              const avatarColor = m?.settings?.avatarColor ?? '#6366f1';
              const isOpen      = activeCard === s.id;

              return (
                <div key={s.id} className={`tda-card${isOpen ? ' open' : ''}`}>
                  {/* Card header */}
                  <div className="tda-card-header">
                    <Avatar
                      name={m?.full_name || s.user_id}
                      color={avatarColor}
                      src={m?.settings?.avatar ?? null}
                      size={40}
                    />
                    <div className="tda-card-meta">
                      <div className="tda-card-name">{m?.full_name || 'Team member'}</div>
                      <div className="tda-card-role">{m?.role || 'Member'}</div>
                    </div>
                  </div>

                  {/* Quick stats row */}
                  <div className="tda-card-stats">
                    <div className="tda-mini-stat">
                      <span className="tda-mini-val">{tasks.length}</span>
                      <span className="tda-mini-lbl">tasks</span>
                    </div>
                    {s.focus_minutes > 0 && (
                      <div className="tda-mini-stat">
                        <span className="tda-mini-val">{fmtMin(s.focus_minutes)}</span>
                        <span className="tda-mini-lbl">focus</span>
                      </div>
                    )}
                    {s.reflection && (
                      <div className="tda-mini-stat">
                        <span className="tda-mini-val">✍️</span>
                        <span className="tda-mini-lbl">reflection</span>
                      </div>
                    )}
                  </div>

                  {/* Task preview (top 3) */}
                  {tasks.length > 0 && (
                    <div className="tda-task-preview">
                      {tasks.slice(0, isOpen ? tasks.length : 3).map((t, i) => (
                        <div key={i} className="tda-task-row">
                          <span className="tda-task-check">✓</span>
                          <span className="tda-task-text">{t.text || t}</span>
                          {t.priority && t.priority !== 'none' && (
                            <span
                              className="tda-pri-dot"
                              style={{ background: PRI_COLOR[t.priority] || '#94a3b8' }}
                            />
                          )}
                        </div>
                      ))}
                      {!isOpen && tasks.length > 3 && (
                        <div className="tda-more-tasks">+{tasks.length - 3} more</div>
                      )}
                    </div>
                  )}

                  {/* Expanded: reflection */}
                  {isOpen && s.reflection && (
                    <div className="tda-reflection-box">
                      <div className="tda-reflection-label">Reflection</div>
                      <div className="tda-reflection-text">{s.reflection}</div>
                    </div>
                  )}

                  {/* Expand toggle */}
                  {(tasks.length > 3 || s.reflection) && (
                    <button
                      className="tda-expand-btn"
                      onClick={() => setActiveCard(isOpen ? null : s.id)}
                    >
                      {isOpen ? 'Show less ▲' : 'Show more ▼'}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
