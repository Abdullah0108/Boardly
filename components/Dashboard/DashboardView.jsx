'use client';

import { useState, useEffect, useMemo } from 'react';
import { supabase } from '@/lib/supabase';
import Avatar from '@/components/Avatar';
import { fmtD, COLS } from '@/lib/constants';
import { fmtMinutes } from '@/components/TimeTracker/TimerButton';

/* ─────────────────────────────────────────────────────────────
   Focus Stats Tab
───────────────────────────────────────────────────────────── */
function FocusTab({ workspaceId, userId }) {
  const [sessions, setSessions] = useState([]);
  const [loading,  setLoading]  = useState(true);

  useEffect(() => {
    if (!workspaceId || !userId) return;
    setLoading(true);
    const weekAgo = new Date(Date.now() - 7 * 24 * 3600 * 1000);
    supabase
      .from('focus_sessions')
      .select('*')
      .eq('workspace_id', workspaceId)
      .eq('user_id', userId)
      .gte('created_at', weekAgo.toISOString())
      .order('created_at', { ascending: false })
      .then(({ data }) => {
        setSessions(data ?? []);
        setLoading(false);
      });
  }, [workspaceId, userId]);

  if (loading) {
    return (
      <div className="dash-loading"><div className="spinner" /> Loading focus data…</div>
    );
  }

  const completed    = sessions.filter((s) => s.status === 'completed');
  const interrupted  = sessions.filter((s) => s.status === 'interrupted');
  const totalMinutes = completed.reduce((sum, s) => sum + (s.actual_duration || s.planned_duration || 0), 0);

  // Today's streak: completed sessions today
  const todayStart = new Date(); todayStart.setHours(0, 0, 0, 0);
  const todayStreak = sessions.filter(
    (s) => s.status === 'completed' && new Date(s.created_at) >= todayStart
  ).length;

  // Top distractions blocked — aggregate distractions_blocked counts
  const totalBlocked = sessions.reduce((sum, s) => sum + (s.distractions_blocked || 0), 0);

  // Daily focus time (last 7 days)
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(Date.now() - (6 - i) * 864e5);
    return {
      date:  d.toISOString().slice(0, 10),
      label: d.toLocaleDateString('en-US', { weekday: 'short' }).slice(0, 3),
    };
  });
  const dailyMins = days.map(({ date, label }) => ({
    label,
    value: sessions
      .filter((s) => s.status === 'completed' && s.created_at?.slice(0, 10) === date)
      .reduce((sum, s) => sum + (s.actual_duration || s.planned_duration || 0), 0),
  }));
  const maxMins = Math.max(...dailyMins.map((d) => d.value), 1);

  return (
    <div className="dash-grid">
      {/* Summary stats */}
      <Widget title="Focus This Week" span={2}>
        <div className="dash-stat-row">
          <Stat label="Total Focus Time" value={`${totalMinutes}m`} color="var(--accent)" />
          <Stat label="Sessions Completed" value={completed.length} color="#22c55e" />
          <Stat label="Interrupted" value={interrupted.length} color={interrupted.length > 0 ? '#ef4444' : undefined} />
          <Stat label="Distractions Blocked" value={totalBlocked} color="#8b5cf6" />
          <Stat label="Today's Streak" value={`${todayStreak} session${todayStreak !== 1 ? 's' : ''}`} color="#f59e0b" />
        </div>
      </Widget>

      {/* Daily bar chart */}
      <Widget title="Daily Focus Time (7 days)">
        {dailyMins.every((d) => d.value === 0) ? (
          <div className="dash-empty">No focus sessions in the last 7 days.</div>
        ) : (
          <div className="dash-bar-chart" style={{ height: 80 }}>
            {dailyMins.map((d, i) => (
              <div key={i} className="dash-bar-col">
                <div
                  className="dash-bar-fill"
                  style={{
                    height: `${(d.value / maxMins) * 100}%`,
                    background: 'var(--accent)',
                    opacity: d.value === 0 ? 0.15 : 0.85,
                  }}
                  title={`${d.label}: ${d.value}m`}
                />
                <div className="dash-bar-col-label">{d.label}</div>
              </div>
            ))}
          </div>
        )}
      </Widget>

      {/* Session list */}
      <Widget title="Recent Sessions">
        {sessions.length === 0 ? (
          <div className="dash-empty">No focus sessions yet. Start your first one!</div>
        ) : (
          <div className="dash-entry-list">
            {sessions.slice(0, 8).map((s) => (
              <div key={s.id} className="dash-entry-row">
                <span className="dash-entry-date">{new Date(s.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</span>
                <span className="dash-entry-desc" style={{ flex: 1 }}>
                  {s.task_label || 'Focus session'}
                </span>
                <span className="dash-entry-dur">{s.actual_duration || s.planned_duration}m</span>
                <span style={{
                  fontSize: 10, padding: '2px 7px', borderRadius: 10, fontWeight: 500,
                  background: s.status === 'completed' ? 'rgba(34,197,94,0.12)' : s.status === 'interrupted' ? 'rgba(239,68,68,0.12)' : 'rgba(99,102,241,0.12)',
                  color: s.status === 'completed' ? '#22c55e' : s.status === 'interrupted' ? '#ef4444' : '#818cf8',
                }}>
                  {s.status}
                </span>
              </div>
            ))}
          </div>
        )}
      </Widget>

      {/* Completion rate */}
      <Widget title="Completion Rate">
        {sessions.length === 0 ? (
          <div className="dash-empty">No sessions yet.</div>
        ) : (
          <div style={{ textAlign: 'center', padding: '16px 0' }}>
            <div style={{ fontSize: 48, fontWeight: 800, color: 'var(--text)', lineHeight: 1 }}>
              {sessions.length > 0 ? Math.round((completed.length / sessions.length) * 100) : 0}%
            </div>
            <div style={{ fontSize: 12, color: 'var(--text3)', marginTop: 6 }}>
              {completed.length} of {sessions.length} sessions completed
            </div>
            <div style={{
              marginTop: 14, height: 8, borderRadius: 8,
              background: 'var(--surface2)', overflow: 'hidden',
            }}>
              <div style={{
                height: '100%',
                width: `${sessions.length > 0 ? (completed.length / sessions.length) * 100 : 0}%`,
                background: 'var(--accent)',
                borderRadius: 8,
                transition: 'width .6s ease',
              }} />
            </div>
          </div>
        )}
      </Widget>
    </div>
  );
}

/* ─────────────────────────────────────────
   Pure CSS bar chart — no library
───────────────────────────────────────── */
function BarChart({ data = [], color = 'var(--accent)', height = 72 }) {
  const max = Math.max(...data.map((d) => d.value), 1);
  return (
    <div className="dash-bar-chart" style={{ height }}>
      {data.map((d, i) => (
        <div key={i} className="dash-bar-col">
          <div
            className="dash-bar-fill"
            style={{
              height: `${(d.value / max) * 100}%`,
              background: d.color || color,
              opacity: d.value === 0 ? 0.18 : 0.85,
            }}
            title={`${d.label}: ${d.value}`}
          />
          <div className="dash-bar-col-label">{d.label}</div>
        </div>
      ))}
    </div>
  );
}

/* ─────────────────────────────────────────
   Horizontal bar list (labelled rows)
───────────────────────────────────────── */
function HBarList({ data = [], color = 'var(--accent)' }) {
  const max = Math.max(...data.map((d) => d.value), 1);
  return (
    <div className="dash-hbar-list">
      {data.map((d, i) => (
        <div key={i} className="dash-hbar-row">
          <div className="dash-hbar-label" title={d.label}>{d.label}</div>
          <div className="dash-hbar-track">
            <div
              className="dash-hbar-fill"
              style={{ width: `${(d.value / max) * 100}%`, background: d.color || color }}
            />
          </div>
          <div className="dash-hbar-val">{d.value}</div>
        </div>
      ))}
    </div>
  );
}

/* ─────────────────────────────────────────
   Stat card
───────────────────────────────────────── */
function Stat({ label, value, sub, color }) {
  return (
    <div className="dash-stat">
      <div className="dash-stat-value" style={color ? { color } : {}}>{value}</div>
      <div className="dash-stat-label">{label}</div>
      {sub && <div className="dash-stat-sub">{sub}</div>}
    </div>
  );
}

/* ─────────────────────────────────────────
   Widget wrapper
───────────────────────────────────────── */
function Widget({ title, children, span = 1, action }) {
  return (
    <div className={`dash-widget${span === 2 ? ' span-2' : ''}`}>
      <div className="dash-widget-hd">
        <span className="dash-widget-title">{title}</span>
        {action && <span className="dash-widget-action">{action}</span>}
      </div>
      <div className="dash-widget-body">{children}</div>
    </div>
  );
}

/* ─────────────────────────────────────────
   Date helpers
───────────────────────────────────────── */
const today = () => new Date().toISOString().slice(0, 10);
const daysAgo = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);

function getLast7Days() {
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(Date.now() - (6 - i) * 864e5);
    return {
      date: d.toISOString().slice(0, 10),
      label: d.toLocaleDateString('en-US', { weekday: 'short' }).slice(0, 3),
    };
  });
}

function getLast4Weeks() {
  return Array.from({ length: 4 }, (_, i) => {
    const end = new Date(Date.now() - i * 7 * 864e5);
    const start = new Date(end.getTime() - 7 * 864e5);
    return {
      start: start.toISOString().slice(0, 10),
      end:   end.toISOString().slice(0, 10),
      label: `W${4 - i}`,
    };
  }).reverse();
}

/* ─────────────────────────────────────────
   Status colors
───────────────────────────────────────── */
const STATUS_COLORS = {
  todo:       '#94a3b8',
  inprogress: '#3b82f6',
  review:     '#8b5cf6',
  done:       '#16a34a',
};
const PRIORITY_COLORS = {
  low:    '#16a34a',
  medium: '#b45309',
  high:   '#dc2626',
};

/* ═══════════════════════════════════════════════
   PERSONAL TAB
═══════════════════════════════════════════════ */
function PersonalTab({ userId, workspaceId, allTickets, timeEntries }) {
  const myTickets = useMemo(
    () => allTickets.filter((t) => t.assignee === userId),
    [allTickets, userId]
  );

  const todayStr   = today();
  const weekStart  = daysAgo(6);
  const monthStart = daysAgo(29);

  // Ticket stats
  const total     = myTickets.length;
  const done      = myTickets.filter((t) => t.status === 'done').length;
  const inProg    = myTickets.filter((t) => t.status === 'inprogress').length;
  const overdue   = myTickets.filter(
    (t) => t.due_date && t.due_date < todayStr && t.status !== 'done'
  ).length;

  // Time stats
  const weekMins  = timeEntries
    .filter((e) => e.date >= weekStart && e.date <= todayStr)
    .reduce((s, e) => s + (e.duration_minutes || 0), 0);
  const monthMins = timeEntries
    .filter((e) => e.date >= monthStart && e.date <= todayStr)
    .reduce((s, e) => s + (e.duration_minutes || 0), 0);
  const billableMins = timeEntries
    .filter((e) => e.date >= weekStart && e.is_billable)
    .reduce((s, e) => s + (e.duration_minutes || 0), 0);

  // 7-day time logged per day
  const days7 = getLast7Days();
  const timePerDay = days7.map(({ date, label }) => ({
    label,
    value: timeEntries
      .filter((e) => e.date === date)
      .reduce((s, e) => s + (e.duration_minutes || 0), 0),
  }));

  // Status distribution of MY tickets
  const statusDist = COLS.map((c) => ({
    label: c.label.split(' ')[0],
    value: myTickets.filter((t) => t.status === c.id).length,
    color: STATUS_COLORS[c.id],
  }));

  // Priority distribution
  const priorityDist = ['high', 'medium', 'low'].map((p) => ({
    label: p.charAt(0).toUpperCase() + p.slice(1),
    value: myTickets.filter((t) => t.priority === p && t.status !== 'done').length,
    color: PRIORITY_COLORS[p],
  }));

  // Recent time entries (last 5)
  const recentEntries = [...timeEntries].slice(0, 5);

  return (
    <div className="dash-grid">
      {/* Stats row */}
      <Widget title="My Tasks" span={2}>
        <div className="dash-stat-row">
          <Stat label="Total Assigned" value={total} />
          <Stat label="Completed" value={done} color="#16a34a" />
          <Stat label="In Progress" value={inProg} color="#3b82f6" />
          <Stat label="Overdue" value={overdue} color={overdue > 0 ? '#dc2626' : undefined} />
        </div>
      </Widget>

      <Widget title="Time This Week" span={2}>
        <div className="dash-stat-row">
          <Stat label="This Week" value={fmtMinutes(weekMins)} />
          <Stat label="This Month" value={fmtMinutes(monthMins)} />
          <Stat label="Billable (week)" value={fmtMinutes(billableMins)} color="#16a34a" />
          <Stat
            label="Non-billable"
            value={fmtMinutes(weekMins - billableMins)}
            color="var(--text3)"
          />
        </div>
      </Widget>

      {/* 7-day time chart */}
      <Widget title="Daily Time Logged (7 days)">
        {timePerDay.every((d) => d.value === 0) ? (
          <div className="dash-empty">No time logged in the last 7 days.</div>
        ) : (
          <BarChart data={timePerDay} height={80} />
        )}
      </Widget>

      {/* Task status */}
      <Widget title="My Tasks by Status">
        <HBarList data={statusDist} />
      </Widget>

      {/* Priority breakdown */}
      <Widget title="Open Tasks by Priority">
        <HBarList data={priorityDist} />
      </Widget>

      {/* Recent time entries */}
      <Widget title="Recent Time Entries">
        {recentEntries.length === 0 ? (
          <div className="dash-empty">No time entries yet.</div>
        ) : (
          <div className="dash-entry-list">
            {recentEntries.map((e) => (
              <div key={e.id} className="dash-entry-row">
                <span className="dash-entry-date">{fmtD(e.date)}</span>
                <span className="dash-entry-desc">{e.description || '—'}</span>
                <span className="dash-entry-dur">{fmtMinutes(e.duration_minutes)}</span>
                {e.is_billable && <span className="dash-entry-bill">$</span>}
              </div>
            ))}
          </div>
        )}
      </Widget>
    </div>
  );
}

/* ═══════════════════════════════════════════════
   TEAM TAB
═══════════════════════════════════════════════ */
function TeamTab({ userId, allTickets, allMembers, allTeams, teamMemberLinks }) {
  const [selectedTeam, setSelectedTeam] = useState(allTeams[0]?.id ?? null);

  const team = allTeams.find((t) => t.id === selectedTeam);
  const teamTickets = useMemo(
    () => allTickets.filter((t) => t.team_id === selectedTeam),
    [allTickets, selectedTeam]
  );

  const todayStr = today();
  const teamMemberIds = teamMemberLinks
    .filter((tm) => tm.team_id === selectedTeam)
    .map((tm) => tm.user_id);

  const teamMemberObjs = allMembers.filter(
    (m) => m.is_founder || teamMemberIds.includes(m.user_id)
  );

  // Team ticket stats
  const total   = teamTickets.length;
  const done    = teamTickets.filter((t) => t.status === 'done').length;
  const inProg  = teamTickets.filter((t) => t.status === 'inprogress').length;
  const overdue = teamTickets.filter(
    (t) => t.due_date && t.due_date < todayStr && t.status !== 'done'
  ).length;
  const completionRate = total > 0 ? Math.round((done / total) * 100) : 0;

  // Workload per member (open tickets)
  const workload = teamMemberObjs.map((m) => ({
    label: m.full_name?.split(' ')[0] || '?',
    value: teamTickets.filter((t) => t.assignee === m.user_id && t.status !== 'done').length,
    color: m.settings?.avatarColor || 'var(--accent)',
  })).sort((a, b) => b.value - a.value);

  // Status distribution
  const statusDist = COLS.map((c) => ({
    label: c.label.split(' ')[0],
    value: teamTickets.filter((t) => t.status === c.id).length,
    color: STATUS_COLORS[c.id],
  }));

  // 4-week completion velocity (tickets moved to done in each week)
  // We can't track when tickets were completed (no completed_at), so use created_at for created
  const weeks4 = getLast4Weeks();
  const velocity = weeks4.map(({ start, end, label }) => ({
    label,
    value: teamTickets.filter(
      (t) => t.status === 'done' && t.created_at >= start && t.created_at <= end
    ).length,
  }));

  // Priority breakdown (open only)
  const priorityDist = ['high', 'medium', 'low'].map((p) => ({
    label: p.charAt(0).toUpperCase() + p.slice(1),
    value: teamTickets.filter((t) => t.priority === p && t.status !== 'done').length,
    color: PRIORITY_COLORS[p],
  }));

  return (
    <div>
      {allTeams.length > 1 && (
        <div className="dash-team-selector">
          {allTeams.map((t) => (
            <button
              key={t.id}
              className={`dash-team-btn${selectedTeam === t.id ? ' active' : ''}`}
              onClick={() => setSelectedTeam(t.id)}
            >
              {t.name}
            </button>
          ))}
        </div>
      )}

      <div className="dash-grid">
        <Widget title={`${team?.name ?? 'Team'} Overview`} span={2}>
          <div className="dash-stat-row">
            <Stat label="Total Tickets" value={total} />
            <Stat label="Completed" value={done} color="#16a34a" />
            <Stat label="In Progress" value={inProg} color="#3b82f6" />
            <Stat label="Overdue" value={overdue} color={overdue > 0 ? '#dc2626' : undefined} />
            <Stat label="Completion %" value={`${completionRate}%`} color="#8b5cf6" />
          </div>
        </Widget>

        <Widget title="Member Workload (open tickets)">
          {workload.length === 0 ? (
            <div className="dash-empty">No members in this team.</div>
          ) : (
            <HBarList data={workload} />
          )}
        </Widget>

        <Widget title="Status Distribution">
          <HBarList data={statusDist} />
        </Widget>

        <Widget title="Velocity (4 weeks, tickets created)">
          <BarChart data={velocity} height={80} />
        </Widget>

        <Widget title="Open Tickets by Priority">
          <HBarList data={priorityDist} />
        </Widget>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════
   BOARD / WORKSPACE TAB
═══════════════════════════════════════════════ */
function BoardTab({ allTickets, allTeams, allMembers }) {
  const todayStr = today();

  const total   = allTickets.length;
  const done    = allTickets.filter((t) => t.status === 'done').length;
  const inProg  = allTickets.filter((t) => t.status === 'inprogress').length;
  const overdue = allTickets.filter(
    (t) => t.due_date && t.due_date < todayStr && t.status !== 'done'
  ).length;
  const completionRate = total > 0 ? Math.round((done / total) * 100) : 0;

  // Status dist
  const statusDist = COLS.map((c) => ({
    label: c.label,
    value: allTickets.filter((t) => t.status === c.id).length,
    color: STATUS_COLORS[c.id],
  }));

  // Priority dist (all)
  const priorityDist = ['high', 'medium', 'low'].map((p) => ({
    label: p.charAt(0).toUpperCase() + p.slice(1),
    value: allTickets.filter((t) => t.priority === p).length,
    color: PRIORITY_COLORS[p],
  }));

  // Tickets per team
  const teamDist = allTeams.map((t) => ({
    label: t.name,
    value: allTickets.filter((tk) => tk.team_id === t.id).length,
  })).sort((a, b) => b.value - a.value);

  // Top assignees by open tickets
  const topAssignees = allMembers
    .map((m) => ({
      label: m.full_name?.split(' ')[0] || '?',
      full:  m.full_name,
      value: allTickets.filter(
        (t) => t.assignee === m.user_id && t.status !== 'done'
      ).length,
      color: m.settings?.avatarColor,
    }))
    .filter((a) => a.value > 0)
    .sort((a, b) => b.value - a.value)
    .slice(0, 8);

  // Weekly ticket creation (last 8 weeks)
  const weeks8 = Array.from({ length: 8 }, (_, i) => {
    const end   = new Date(Date.now() - i * 7 * 864e5);
    const start = new Date(end.getTime() - 7 * 864e5);
    return {
      start: start.toISOString().slice(0, 10),
      end:   end.toISOString().slice(0, 10),
      label: `W${8 - i}`,
    };
  }).reverse();

  const creationTrend = weeks8.map(({ start, end, label }) => ({
    label,
    value: allTickets.filter(
      (t) => t.created_at >= start && t.created_at <= end
    ).length,
  }));

  return (
    <div className="dash-grid">
      <Widget title="Workspace Overview" span={2}>
        <div className="dash-stat-row">
          <Stat label="Total Tickets" value={total} />
          <Stat label="Completed" value={done} color="#16a34a" />
          <Stat label="In Progress" value={inProg} color="#3b82f6" />
          <Stat label="Overdue" value={overdue} color={overdue > 0 ? '#dc2626' : undefined} />
          <Stat label="Completion %" value={`${completionRate}%`} color="#8b5cf6" />
        </div>
      </Widget>

      <Widget title="Status Distribution">
        <HBarList data={statusDist} />
      </Widget>

      <Widget title="Priority Distribution">
        <HBarList data={priorityDist} />
      </Widget>

      <Widget title="Tickets per Team">
        {teamDist.length === 0 ? (
          <div className="dash-empty">No teams found.</div>
        ) : (
          <HBarList data={teamDist} />
        )}
      </Widget>

      <Widget title="Top Assignees (open tickets)">
        {topAssignees.length === 0 ? (
          <div className="dash-empty">No open tickets.</div>
        ) : (
          <HBarList data={topAssignees} />
        )}
      </Widget>

      <Widget title="Ticket Creation Trend (8 weeks)" span={2}>
        <BarChart data={creationTrend} height={90} />
      </Widget>
    </div>
  );
}

/* ═══════════════════════════════════════════════
   MANAGER TAB (founders only)
═══════════════════════════════════════════════ */
function ManagerTab({ workspaceId, allTickets, allMembers, allTeams, teamMemberLinks }) {
  const [wsTimeEntries, setWsTimeEntries] = useState([]);
  const [loading, setLoading]             = useState(true);

  useEffect(() => {
    if (!workspaceId) return;
    const since = daysAgo(29);
    supabase
      .from('time_entries')
      .select('id, user_id, duration_minutes, date, is_billable, ticket_id')
      .eq('workspace_id', workspaceId)
      .eq('is_running', false)
      .gte('date', since)
      .then(({ data }) => {
        setWsTimeEntries(data ?? []);
        setLoading(false);
      });
  }, [workspaceId]);

  const todayStr  = today();
  const weekStart = daysAgo(6);

  // Per-member stats
  const memberStats = allMembers.map((m) => {
    const uid = m.user_id;
    const myTickets    = allTickets.filter((t) => t.assignee === uid);
    const doneCnt      = myTickets.filter((t) => t.status === 'done').length;
    const openCnt      = myTickets.filter((t) => t.status !== 'done').length;
    const overdueCnt   = myTickets.filter(
      (t) => t.due_date && t.due_date < todayStr && t.status !== 'done'
    ).length;
    const weekMins     = wsTimeEntries
      .filter((e) => e.user_id === uid && e.date >= weekStart)
      .reduce((s, e) => s + (e.duration_minutes || 0), 0);
    const totalMins    = wsTimeEntries
      .filter((e) => e.user_id === uid)
      .reduce((s, e) => s + (e.duration_minutes || 0), 0);
    return { m, doneCnt, openCnt, overdueCnt, weekMins, totalMins };
  }).sort((a, b) => b.openCnt - a.openCnt);

  // Team-level stats
  const teamStats = allTeams.map((t) => {
    const tTickets = allTickets.filter((tk) => tk.team_id === t.id);
    const members  = teamMemberLinks.filter((tm) => tm.team_id === t.id).length;
    return {
      name:    t.name,
      total:   tTickets.length,
      done:    tTickets.filter((tk) => tk.status === 'done').length,
      overdue: tTickets.filter(
        (tk) => tk.due_date && tk.due_date < todayStr && tk.status !== 'done'
      ).length,
      members,
    };
  });

  // Workspace totals
  const wsTotal    = allTickets.length;
  const wsDone     = allTickets.filter((t) => t.status === 'done').length;
  const wsOverdue  = allTickets.filter(
    (t) => t.due_date && t.due_date < todayStr && t.status !== 'done'
  ).length;
  const wsTimeMins = wsTimeEntries.reduce((s, e) => s + (e.duration_minutes || 0), 0);
  const billableMins = wsTimeEntries
    .filter((e) => e.is_billable)
    .reduce((s, e) => s + (e.duration_minutes || 0), 0);

  if (loading) {
    return (
      <div className="dash-loading">
        <div className="spinner" /> Loading manager data…
      </div>
    );
  }

  return (
    <div className="dash-grid">
      {/* Workspace summary */}
      <Widget title="Workspace Summary (30 days)" span={2}>
        <div className="dash-stat-row">
          <Stat label="Total Tickets" value={wsTotal} />
          <Stat label="Completed" value={wsDone} color="#16a34a" />
          <Stat label="Overdue" value={wsOverdue} color={wsOverdue > 0 ? '#dc2626' : undefined} />
          <Stat label="Time Logged" value={fmtMinutes(wsTimeMins)} />
          <Stat label="Billable" value={fmtMinutes(billableMins)} color="#16a34a" />
          <Stat label="Members" value={allMembers.length} />
        </div>
      </Widget>

      {/* Team comparison table */}
      <Widget title="Teams Overview" span={2}>
        {teamStats.length === 0 ? (
          <div className="dash-empty">No teams.</div>
        ) : (
          <table className="dash-table">
            <thead>
              <tr>
                <th>Team</th>
                <th>Members</th>
                <th>Total</th>
                <th>Done</th>
                <th>%</th>
                <th>Overdue</th>
              </tr>
            </thead>
            <tbody>
              {teamStats.map((ts, i) => (
                <tr key={i}>
                  <td className="dash-td-bold">{ts.name}</td>
                  <td>{ts.members}</td>
                  <td>{ts.total}</td>
                  <td style={{ color: '#16a34a' }}>{ts.done}</td>
                  <td>{ts.total > 0 ? Math.round((ts.done / ts.total) * 100) : 0}%</td>
                  <td style={{ color: ts.overdue > 0 ? '#dc2626' : 'var(--text3)' }}>
                    {ts.overdue}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Widget>

      {/* Member productivity table */}
      <Widget title="Member Productivity (30 days)" span={2}>
        <table className="dash-table">
          <thead>
            <tr>
              <th>Member</th>
              <th>Open</th>
              <th>Done</th>
              <th>Overdue</th>
              <th>Time (week)</th>
              <th>Time (30d)</th>
            </tr>
          </thead>
          <tbody>
            {memberStats.map(({ m, doneCnt, openCnt, overdueCnt, weekMins, totalMins }) => {
              const avatarColor = m.settings?.avatarColor || '#3b82f6';
              return (
                <tr key={m.id}>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <Avatar
                        name={m.full_name}
                        color={avatarColor}
                        src={m.settings?.avatar || null}
                        size={22}
                      />
                      <span className="dash-td-bold">{m.full_name}</span>
                    </div>
                  </td>
                  <td>{openCnt}</td>
                  <td style={{ color: '#16a34a' }}>{doneCnt}</td>
                  <td style={{ color: overdueCnt > 0 ? '#dc2626' : 'var(--text3)' }}>{overdueCnt}</td>
                  <td style={{ fontFamily: 'var(--mono)', fontSize: 11 }}>{fmtMinutes(weekMins)}</td>
                  <td style={{ fontFamily: 'var(--mono)', fontSize: 11 }}>{fmtMinutes(totalMins)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Widget>
    </div>
  );
}

/* ═══════════════════════════════════════════════
   Main DashboardView
═══════════════════════════════════════════════ */
export default function DashboardView({
  workspaceId,
  userId,
  member,
  allMembers,
  allTeams,
  teamMemberLinks,
  timeEntries,
}) {
  const [tab, setTab]               = useState('personal');
  const [allTickets, setAllTickets] = useState([]);
  const [loading, setLoading]       = useState(true);

  // Date range filter
  const [dateRange, setDateRange] = useState('30d');

  const TABS = [
    { id: 'personal', label: 'My Overview' },
    { id: 'team',     label: 'Team' },
    { id: 'board',    label: 'Board' },
    { id: 'focus',    label: 'Focus Stats' },
    ...(member?.is_founder ? [{ id: 'manager', label: 'Manager' }] : []),
  ];

  useEffect(() => {
    if (!workspaceId) return;
    setLoading(true);
    supabase
      .from('tickets')
      .select('id, title, status, priority, assignee, due_date, created_at, team_id')
      .eq('workspace_id', workspaceId)
      .order('created_at', { ascending: false })
      .then(({ data }) => {
        setAllTickets(data ?? []);
        setLoading(false);
      });
  }, [workspaceId]);

  if (loading) {
    return (
      <div className="dash-page">
        <div className="dash-loading">
          <div className="spinner" /> Loading dashboard…
        </div>
      </div>
    );
  }

  return (
    <div className="dash-page">
      {/* Tab bar */}
      <div className="dash-tabs">
        {TABS.map((t) => (
          <button
            key={t.id}
            className={`dash-tab${tab === t.id ? ' active' : ''}`}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
        <div className="spacer" />
        <span className="dash-refresh-note">Data refreshes on view</span>
      </div>

      {/* Tab content */}
      <div className="dash-content">
        {tab === 'personal' && (
          <PersonalTab
            userId={userId}
            workspaceId={workspaceId}
            allTickets={allTickets}
            timeEntries={timeEntries}
          />
        )}
        {tab === 'team' && (
          <TeamTab
            userId={userId}
            allTickets={allTickets}
            allMembers={allMembers}
            allTeams={allTeams}
            teamMemberLinks={teamMemberLinks}
          />
        )}
        {tab === 'board' && (
          <BoardTab
            allTickets={allTickets}
            allTeams={allTeams}
            allMembers={allMembers}
          />
        )}
        {tab === 'focus' && (
          <FocusTab
            workspaceId={workspaceId}
            userId={userId}
          />
        )}
        {tab === 'manager' && member?.is_founder && (
          <ManagerTab
            workspaceId={workspaceId}
            allTickets={allTickets}
            allMembers={allMembers}
            allTeams={allTeams}
            teamMemberLinks={teamMemberLinks}
          />
        )}
      </div>
    </div>
  );
}
