'use client';
import { useState, useEffect, useRef } from 'react';
import { supabase } from '@/lib/supabase';
import { IconWrapUp, IconTimer, IconCalendar } from '@/components/icons';
import { Plus, X } from '@/components/icons';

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
const TODAY    = () => new Date().toISOString().slice(0, 10);
const TOMORROW = () => {
  const d = new Date(); d.setDate(d.getDate() + 1);
  return d.toISOString().slice(0, 10);
};

// Calendar events created from daily plans are tagged with this in description
const PLAN_TAG = '[daily-plan]';

export default function DailyLogsView({ user, workspaceId }) {
  const [summaries,   setSummaries]   = useState([]);
  const [plans,       setPlans]       = useState({});
  const [calEvents,   setCalEvents]   = useState({}); // { [date]: calEvent[] }
  const [loading,     setLoading]     = useState(true);
  const [newItemText, setNewItemText] = useState('');
  const [savingPlan,  setSavingPlan]  = useState(false);
  const inputRef = useRef(null);

  useEffect(() => {
    if (!user?.id || !workspaceId) return;
    loadLogs();
  }, [user?.id, workspaceId]);

  async function loadLogs() {
    setLoading(true);
    const tomorrow = TOMORROW();
    const cutoff   = new Date(); cutoff.setDate(cutoff.getDate() - 60);

    const [{ data: sums }, { data: plansData }, { data: calData }] = await Promise.all([
      supabase.from('daily_summaries')
        .select('*').eq('user_id', user.id).eq('workspace_id', workspaceId)
        .order('date', { ascending: false }).limit(60),
      supabase.from('daily_plans')
        .select('*').eq('user_id', user.id).eq('workspace_id', workspaceId)
        .order('date', { ascending: false }).limit(61),
      supabase.from('calendar_events')
        .select('*')
        .eq('workspace_id', workspaceId)
        .eq('created_by', user.id)
        .eq('all_day', true)
        .gte('start_at', cutoff.toISOString())
        .lte('start_at', `${tomorrow}T23:59:59.999Z`),
    ]);

    setSummaries(sums || []);
    const planMap = {};
    (plansData || []).forEach((p) => { planMap[p.date] = p; });
    setPlans(planMap);

    // Group calendar events by date — only non-plan events for the plan column
    const calMap = {};
    (calData || []).forEach((ev) => {
      const date = ev.start_at.slice(0, 10);
      if (!calMap[date]) calMap[date] = [];
      calMap[date].push(ev);
    });
    setCalEvents(calMap);
    setLoading(false);
  }

  // ── Add item to tomorrow's plan + sync to calendar
  async function addTomorrowItem() {
    const text = newItemText.trim();
    if (!text || savingPlan) return;
    setSavingPlan(true);

    const tomorrow = TOMORROW();
    const existing = plans[tomorrow]?.items || [];
    const updatedItems = [...existing, { text, done: false }];

    const { data: saved } = await supabase
      .from('daily_plans')
      .upsert(
        { user_id: user.id, workspace_id: workspaceId, date: tomorrow, items: updatedItems },
        { onConflict: 'user_id,workspace_id,date' }
      )
      .select().single();

    if (saved) setPlans((prev) => ({ ...prev, [tomorrow]: saved }));

    // Mirror to calendar as an all-day work-block (tagged so we can identify it)
    const { data: calEv } = await supabase.from('calendar_events')
      .insert({
        workspace_id: workspaceId,
        created_by:   user.id,
        title:        text,
        event_type:   'work_block',
        start_at:     `${tomorrow}T00:00:00.000Z`,
        end_at:       `${tomorrow}T23:59:59.000Z`,
        all_day:      true,
        is_private:   true,
        color:        '#0891b2',
        description:  PLAN_TAG,
      })
      .select().single();

    if (calEv) {
      setCalEvents((prev) => ({
        ...prev,
        [tomorrow]: [...(prev[tomorrow] || []), calEv],
      }));
    }

    setNewItemText('');
    inputRef.current?.focus();
    setSavingPlan(false);
  }

  // ── Remove an item from tomorrow's plan and delete its calendar mirror
  async function removeTomorrowItem(index) {
    const tomorrow  = TOMORROW();
    const plan      = plans[tomorrow];
    if (!plan) return;
    const removedText = plan.items[index]?.text;
    const updatedItems = plan.items.filter((_, i) => i !== index);

    const { data: saved } = await supabase
      .from('daily_plans')
      .upsert(
        { user_id: user.id, workspace_id: workspaceId, date: tomorrow, items: updatedItems },
        { onConflict: 'user_id,workspace_id,date' }
      )
      .select().single();

    if (saved) setPlans((prev) => ({ ...prev, [tomorrow]: saved }));

    // Delete matching calendar event (tagged + same title)
    if (removedText) {
      const matchingCal = (calEvents[tomorrow] || []).find(
        (ev) => ev.description === PLAN_TAG && ev.title === removedText
      );
      if (matchingCal) {
        await supabase.from('calendar_events').delete().eq('id', matchingCal.id);
        setCalEvents((prev) => ({
          ...prev,
          [tomorrow]: (prev[tomorrow] || []).filter((ev) => ev.id !== matchingCal.id),
        }));
      }
    }
  }

  const allDates = [...new Set([
    TOMORROW(),
    ...summaries.map((s) => s.date),
    ...Object.keys(plans),
  ])].sort((a, b) => b.localeCompare(a));

  const tomorrow     = TOMORROW();
  const tomorrowPlan = plans[tomorrow];
  const tomorrowItems = (tomorrowPlan?.items || []).filter((it) => it.text);

  if (loading) return <div className="loading"><div className="spinner" />Loading…</div>;

  return (
    <div className="logs-wrap">
      <div className="logs-header">
        <h2 className="logs-title">Daily Logs</h2>
        <div className="logs-subtitle">Your personal history — only visible to you</div>
      </div>

      {/* ── Plan for Tomorrow card ── */}
      <div className="plan-tomorrow-card">
        <div className="plan-tomorrow-head">
          <IconCalendar size={15} />
          <span>Plan for Tomorrow</span>
          <span className="plan-tomorrow-date">{fmtDate(tomorrow)}</span>
        </div>

        {tomorrowItems.length > 0 && (
          <ul className="plan-tomorrow-list">
            {tomorrowItems.map((it, i) => (
              <li key={i} className="plan-tomorrow-item">
                <span className="plan-tomorrow-dot">·</span>
                <span className="plan-tomorrow-text">{it.text}</span>
                <button
                  className="plan-tomorrow-rm"
                  onClick={() => removeTomorrowItem(i)}
                  title="Remove"
                >
                  <X />
                </button>
              </li>
            ))}
          </ul>
        )}

        <div className="plan-tomorrow-input-row">
          <input
            ref={inputRef}
            className="plan-tomorrow-input"
            placeholder="Add a plan item…"
            value={newItemText}
            onChange={(e) => setNewItemText(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') addTomorrowItem(); }}
            disabled={savingPlan}
          />
          <button
            className="plan-tomorrow-add"
            onClick={addTomorrowItem}
            disabled={!newItemText.trim() || savingPlan}
            title="Add item"
          >
            {savingPlan ? <div className="spinner" style={{ width: 12, height: 12, borderWidth: 2 }} /> : <Plus />}
          </button>
        </div>

        {(calEvents[tomorrow] || []).filter((ev) => ev.description !== PLAN_TAG).length > 0 && (
          <div className="plan-tomorrow-cal-events">
            <span className="plan-tomorrow-cal-label">Also in calendar:</span>
            {(calEvents[tomorrow] || [])
              .filter((ev) => ev.description !== PLAN_TAG)
              .map((ev) => (
                <span key={ev.id} className="plan-cal-chip" style={{ borderColor: ev.color || '#0891b2' }}>
                  {ev.title}
                </span>
              ))}
          </div>
        )}
      </div>

      {/* ── History table ── */}
      {allDates.filter((d) => d !== tomorrow).length === 0 ? (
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
            {allDates.filter((d) => d !== tomorrow).map((date) => {
              const summary   = summaries.find((s) => s.date === date);
              const plan      = plans[date];
              const isToday   = date === TODAY();
              const tasks     = [...(summary?.completed_tasks || []), ...(summary?.manual_entries || []).map((e) => ({ text: e }))];
              const planItems = (plan?.items || []).filter((it) => it.text);
              // Calendar events for this date that are NOT plan mirrors
              const extraCalEvents = (calEvents[date] || []).filter((ev) => ev.description !== PLAN_TAG);

              return (
                <tr key={date} className="logs-tr">
                  <td className="logs-td" data-label="Date">
                    <div className="logs-td-date">
                      {isToday ? <span style={{ fontWeight: 700 }}>Today</span> : <span>{fmtDate(date)}</span>}
                    </div>
                  </td>

                  <td className="logs-td" data-label="Completed">
                    {tasks.length > 0 ? (
                      <div className="logs-task-list">
                        {tasks.slice(0, 4).map((t, i) => (
                          <div key={i} className="logs-task-item">
                            <span className="logs-task-dot">·</span>
                            <span>{t.text || t}</span>
                          </div>
                        ))}
                        {tasks.length > 4 && <div className="logs-task-more">+{tasks.length - 4} more</div>}
                      </div>
                    ) : <span className="log-empty-note">—</span>}
                  </td>

                  <td className="logs-td" data-label="Focus">
                    {summary?.focus_minutes > 0 ? (
                      <div className="logs-td-focus">
                        <IconTimer size={12} />
                        {fmtMin(summary.focus_minutes)}
                      </div>
                    ) : <span className="log-empty-note">—</span>}
                  </td>

                  <td className="logs-td" data-label="Reflection">
                    {summary?.reflection
                      ? <div className="logs-reflection-text">{summary.reflection}</div>
                      : <span className="log-empty-note">—</span>}
                  </td>

                  <td className="logs-td" data-label="Plan">
                    {planItems.length > 0 || extraCalEvents.length > 0 ? (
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
                        {extraCalEvents.slice(0, 2).map((ev) => (
                          <div key={ev.id} className="logs-plan-item logs-cal-event-item">
                            <IconCalendar size={10} />
                            <span>{ev.title}</span>
                          </div>
                        ))}
                        {extraCalEvents.length > 2 && (
                          <div className="logs-task-more">+{extraCalEvents.length - 2} cal</div>
                        )}
                        {planItems.length > 0 && <span className="log-private-badge">private</span>}
                      </div>
                    ) : <span className="log-empty-note">—</span>}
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
