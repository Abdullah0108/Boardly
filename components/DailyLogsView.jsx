'use client';
import { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { IconWrapUp, IconCheckSquare, IconEdit2, IconTimer, IconMoon, IconCalendarDay } from '@/components/icons';

const fmtDate = (d) => {
  if (!d) return '';
  const dt = new Date(d + 'T12:00:00');
  return dt.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
};
const fmtMin = (m) => {
  if (!m) return null;
  const h = Math.floor(m / 60), mins = m % 60;
  if (h && mins) return `${h}h ${mins}m`;
  if (h)         return `${h}h`;
  return `${mins}m`;
};
const TODAY = () => new Date().toISOString().slice(0, 10);

export default function DailyLogsView({ user, workspaceId }) {
  const [summaries, setSummaries] = useState([]);
  const [plans,     setPlans]     = useState({});
  const [loading,   setLoading]   = useState(true);
  const [expanded,  setExpanded]  = useState({});

  useEffect(() => {
    if (!user?.id || !workspaceId) return;
    loadLogs();
  }, [user?.id, workspaceId]);

  async function loadLogs() {
    setLoading(true);
    const [{ data: sums }, { data: plansData }] = await Promise.all([
      supabase.from('daily_summaries').select('*').eq('user_id', user.id).eq('workspace_id', workspaceId).order('date', { ascending: false }).limit(60),
      supabase.from('daily_plans').select('*').eq('user_id', user.id).eq('workspace_id', workspaceId).order('date', { ascending: false }).limit(60),
    ]);
    setSummaries(sums || []);
    const planMap = {};
    (plansData || []).forEach((p) => { planMap[p.date] = p; });
    setPlans(planMap);
    if (sums?.length) setExpanded({ [sums[0].date]: true });
    setLoading(false);
  }

  function toggleExpand(date) {
    setExpanded((prev) => ({ ...prev, [date]: !prev[date] }));
  }

  const allDates = [...new Set([
    ...summaries.map((s) => s.date),
    ...Object.keys(plans),
  ])].sort((a, b) => b.localeCompare(a));

  if (loading) return <div className="loading"><div className="spinner" />Loading…</div>;

  return (
    <div className="logs-wrap">
      <div className="logs-header">
        <h2 className="logs-title">Daily Logs</h2>
        <div className="logs-subtitle">Your personal history — only visible to you</div>
      </div>

      {allDates.length === 0 && (
        <div className="logs-empty">
          <IconWrapUp size={40} />
          <div style={{ fontWeight: 600, marginTop: 12 }}>No logs yet</div>
          <div style={{ fontSize: 13, color: 'var(--text3)', marginTop: 6 }}>
            Complete your first daily wrap-up to start your history.
          </div>
        </div>
      )}

      <div className="logs-timeline">
        {allDates.map((date) => {
          const summary = summaries.find((s) => s.date === date);
          const plan = plans[date];
          const isOpen = expanded[date];
          const isToday = date === TODAY();
          const totalTasks = (summary?.completed_tasks?.length || 0) + (summary?.manual_entries?.length || 0);

          return (
            <div key={date} className={`log-card${isOpen ? ' open' : ''}`}>
              <button className="log-card-header" onClick={() => toggleExpand(date)}>
                <div className="log-card-date">
                  {isToday ? <><IconCalendarDay size={13} />&nbsp;Today</> : fmtDate(date)}
                </div>
                <div className="log-card-meta">
                  {summary && (
                    <>
                      {totalTasks > 0 && (
                        <span className="log-meta-pill tasks">
                          <IconCheckSquare size={11} />&nbsp;{totalTasks} task{totalTasks > 1 ? 's' : ''}
                        </span>
                      )}
                      {summary.focus_minutes > 0 && (
                        <span className="log-meta-pill time">
                          <IconTimer size={11} />&nbsp;{fmtMin(summary.focus_minutes)}
                        </span>
                      )}
                    </>
                  )}
                  {plan && <span className="log-meta-pill plan"><IconMoon size={11} />&nbsp;plan</span>}
                  {!summary && !plan && <span className="log-meta-pill empty">no entry</span>}
                </div>
                <span className="log-chevron">{isOpen ? '▲' : '▼'}</span>
              </button>

              {isOpen && (
                <div className="log-card-body">
                  {summary ? (
                    <>
                      {totalTasks > 0 && (
                        <div className="log-section">
                          <div className="log-section-label"><IconCheckSquare size={12} />&nbsp;Completed</div>
                          {(summary.completed_tasks || []).map((t, i) => (
                            <div key={i} className="log-task-row">
                              <span className="log-task-check">·</span>
                              <span className="log-task-text">{t.text || t}</span>
                            </div>
                          ))}
                          {(summary.manual_entries || []).map((e, i) => (
                            <div key={`m${i}`} className="log-task-row">
                              <span className="log-task-check">·</span>
                              <span className="log-task-text">{e}</span>
                            </div>
                          ))}
                        </div>
                      )}

                      {summary.focus_minutes > 0 && (
                        <div className="log-section log-focus-row">
                          <IconTimer size={13} />
                          <span>Logged <strong>{fmtMin(summary.focus_minutes)}</strong> of work</span>
                        </div>
                      )}

                      {summary.reflection && (
                        <div className="log-section">
                          <div className="log-section-label"><IconEdit2 size={12} />&nbsp;Reflection</div>
                          <div className="log-reflection">{summary.reflection}</div>
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="log-empty-note">No wrap-up recorded for this day</div>
                  )}

                  {plan && (plan.items || []).filter((it) => it.text).length > 0 && (
                    <div className="log-section log-plan-section">
                      <div className="log-section-label log-plan-label">
                        <IconMoon size={12} />&nbsp;Plan for this day
                        <span className="log-private-badge">private</span>
                      </div>
                      {plan.items.filter((it) => it.text).map((it, i) => (
                        <div key={i} className="log-plan-row">
                          <span className="log-plan-bullet">·</span>
                          <span className="log-plan-text">{it.text}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
