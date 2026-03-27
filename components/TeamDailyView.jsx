'use client';
import { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import Avatar from '@/components/Avatar';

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

export default function TeamDailyView({ user, workspaceId, member, allMembers }) {
  const [summaries, setSummaries] = useState([]);
  const [loading,   setLoading]   = useState(true);
  const [filterDate, setFilterDate] = useState(new Date().toISOString().slice(0, 10));
  const [expanded,  setExpanded]  = useState({});

  const canView = member?.is_founder || member?.permission_level === 'manager';

  useEffect(() => {
    if (!workspaceId || !canView) return;
    loadSummaries();
  }, [workspaceId, filterDate]);

  async function loadSummaries() {
    setLoading(true);
    const { data } = await supabase
      .from('daily_summaries')
      .select('*')
      .eq('workspace_id', workspaceId)
      .eq('date', filterDate)
      .order('created_at', { ascending: false });
    setSummaries(data || []);
    setLoading(false);
    // auto-expand all on new date
    const exp = {};
    (data || []).forEach((s) => { exp[s.id] = true; });
    setExpanded(exp);
  }

  function getMember(userId) {
    return allMembers.find((m) => m.user_id === userId);
  }

  if (!canView) {
    return (
      <div className="loading">
        <span style={{ fontSize: 28 }}>🔒</span>
        <span>Only managers and founders can view team activity.</span>
      </div>
    );
  }

  const last7 = LAST_7();

  return (
    <div className="team-daily-wrap">
      <div className="team-daily-header">
        <div>
          <h2 className="team-daily-title">Team Daily Activity</h2>
          <div className="team-daily-sub">Daily summaries from team members</div>
        </div>
        <div className="team-daily-date-filter">
          {last7.map((d) => {
            const isToday = d === new Date().toISOString().slice(0, 10);
            return (
              <button
                key={d}
                className={`team-date-btn${filterDate === d ? ' active' : ''}`}
                onClick={() => setFilterDate(d)}
              >
                {isToday ? 'Today' : fmtDate(d)}
              </button>
            );
          })}
        </div>
      </div>

      {loading ? (
        <div className="loading"><div className="spinner" />Loading…</div>
      ) : summaries.length === 0 ? (
        <div className="team-daily-empty">
          <span style={{ fontSize: 32 }}>📭</span>
          <div style={{ fontWeight: 600, marginTop: 10 }}>No activity for {fmtDate(filterDate)}</div>
          <div style={{ fontSize: 13, color: 'var(--text3)', marginTop: 6 }}>
            Team members haven't submitted wrap-ups for this day yet.
          </div>
        </div>
      ) : (
        <div className="team-daily-list">
          {summaries.map((s) => {
            const m = getMember(s.user_id);
            const totalTasks = (s.completed_tasks?.length || 0) + (s.manual_entries?.length || 0);
            const isOpen = expanded[s.id];
            const avatarColor = m?.settings?.avatarColor ?? '#3b82f6';

            return (
              <div key={s.id} className={`team-member-card${isOpen ? ' open' : ''}`}>
                <button
                  className="team-member-header"
                  onClick={() => setExpanded((p) => ({ ...p, [s.id]: !p[s.id] }))}
                >
                  <Avatar
                    name={m?.full_name || s.user_id}
                    color={avatarColor}
                    src={m?.settings?.avatar ?? null}
                    size={32}
                  />
                  <div className="team-member-info">
                    <div className="team-member-name">{m?.full_name || 'Team member'}</div>
                    <div className="team-member-role">{m?.role || 'Member'}</div>
                  </div>
                  <div className="team-member-pills">
                    {totalTasks > 0 && (
                      <span className="log-meta-pill tasks">✅ {totalTasks} task{totalTasks > 1 ? 's' : ''}</span>
                    )}
                    {s.focus_minutes > 0 && (
                      <span className="log-meta-pill time">⏱ {fmtMin(s.focus_minutes)}</span>
                    )}
                    {s.reflection && <span className="log-meta-pill reflection">📝 reflection</span>}
                  </div>
                  <span className="log-chevron">{isOpen ? '▲' : '▼'}</span>
                </button>

                {isOpen && (
                  <div className="log-card-body">
                    {/* Completed tasks */}
                    {totalTasks > 0 && (
                      <div className="log-section">
                        <div className="log-section-label">✅ Completed</div>
                        {(s.completed_tasks || []).map((t, i) => (
                          <div key={i} className="log-task-row">
                            <span className="log-task-check">✓</span>
                            <span className="log-task-text">{t.text || t}</span>
                            {(t.priority && t.priority !== 'none') && (
                              <span className={`wrapup-pri-dot pri-${t.priority}`} />
                            )}
                          </div>
                        ))}
                        {(s.manual_entries || []).map((e, i) => (
                          <div key={`m${i}`} className="log-task-row">
                            <span className="log-task-check">✓</span>
                            <span className="log-task-text">{e}</span>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Focus time */}
                    {s.focus_minutes > 0 && (
                      <div className="log-section log-focus-row">
                        <span>⏱️</span>
                        <span>Logged <strong>{fmtMin(s.focus_minutes)}</strong> of work</span>
                      </div>
                    )}

                    {/* Reflection */}
                    {s.reflection && (
                      <div className="log-section">
                        <div className="log-section-label">📝 Reflection</div>
                        <div className="log-reflection">{s.reflection}</div>
                      </div>
                    )}

                    {/* NOTE: plan tomorrow is NEVER shown here — it's private */}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
