'use client';
import { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { IconWrapUp, IconTimer } from '@/components/icons';

const fmtDate = (d) => {
  if (!d) return '';
  const dt = new Date(d + 'T12:00:00');
  return dt.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
};
const fmtMin = (m) => {
  if (!m) return '—';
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
    setLoading(false);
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

      {allDates.length === 0 ? (
        <div className="logs-empty">
          <IconWrapUp size={40} />
          <div style={{ fontWeight: 600, marginTop: 12 }}>No logs yet</div>
          <div style={{ fontSize: 13, color: 'var(--text3)', marginTop: 6 }}>
            Complete your first daily wrap-up to start your history.
          </div>
        </div>
      ) : (
        <table className="logs-table">
          <thead>
            <tr>
              <th className="logs-th">Date</th>
              <th className="logs-th">Completed</th>
              <th className="logs-th">Focus</th>
              <th className="logs-th">Reflection</th>
              <th className="logs-th">Plan</th>
            </tr>
          </thead>
          <tbody>
            {allDates.map((date) => {
              const summary   = summaries.find((s) => s.date === date);
              const plan      = plans[date];
              const isToday   = date === TODAY();
              const tasks     = [...(summary?.completed_tasks || []), ...(summary?.manual_entries || []).map((e) => ({ text: e }))];
              const planItems = (plan?.items || []).filter((it) => it.text);

              return (
                <tr key={date} className="logs-tr">

                  {/* Date */}
                  <td className="logs-td" data-label="Date">
                    <div className="logs-td-date">
                      {isToday ? (
                        <span style={{ fontWeight: 700 }}>Today</span>
                      ) : (
                        <span>{fmtDate(date)}</span>
                      )}
                    </div>
                  </td>

                  {/* Tasks */}
                  <td className="logs-td" data-label="Completed">
                    {tasks.length > 0 ? (
                      <div className="logs-task-list">
                        {tasks.slice(0, 4).map((t, i) => (
                          <div key={i} className="logs-task-item">
                            <span className="logs-task-dot">·</span>
                            <span>{t.text || t}</span>
                          </div>
                        ))}
                        {tasks.length > 4 && (
                          <div className="logs-task-more">+{tasks.length - 4} more</div>
                        )}
                      </div>
                    ) : (
                      <span className="log-empty-note">—</span>
                    )}
                  </td>

                  {/* Focus */}
                  <td className="logs-td" data-label="Focus">
                    {summary?.focus_minutes > 0 ? (
                      <div className="logs-td-focus">
                        <IconTimer size={12} />
                        {fmtMin(summary.focus_minutes)}
                      </div>
                    ) : (
                      <span className="log-empty-note">—</span>
                    )}
                  </td>

                  {/* Reflection */}
                  <td className="logs-td" data-label="Reflection">
                    {summary?.reflection ? (
                      <div className="logs-reflection-text">{summary.reflection}</div>
                    ) : (
                      <span className="log-empty-note">—</span>
                    )}
                  </td>

                  {/* Plan */}
                  <td className="logs-td" data-label="Plan">
                    {planItems.length > 0 ? (
                      <div className="logs-plan-list">
                        {planItems.slice(0, 3).map((it, i) => (
                          <div key={i} className="logs-plan-item">
                            <span className="logs-plan-bullet">·</span>
                            <span>{it.text}</span>
                          </div>
                        ))}
                        {planItems.length > 3 && (
                          <div className="logs-task-more">+{planItems.length - 3} more</div>
                        )}
                        <span className="log-private-badge">private</span>
                      </div>
                    ) : (
                      <span className="log-empty-note">—</span>
                    )}
                  </td>

                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </div>
  );
}
