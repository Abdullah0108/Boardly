'use client';

import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/lib/supabase';

/* ── Color swatches for habits ── */
const HABIT_COLORS = ['#3b82f6','#10b981','#f59e0b','#ef4444','#8b5cf6','#ec4899','#06b6d4','#84cc16'];

/* ── SVG icon definitions ── */
const HABIT_ICONS = [
  { key: 'check',    label: 'Done',     path: <><circle cx="12" cy="12" r="10"/><polyline points="9 12 11 14 15 10"/></> },
  { key: 'dumbbell', label: 'Strength', path: <><line x1="6" y1="12" x2="18" y2="12"/><line x1="6" y1="8" x2="6" y2="16"/><line x1="18" y1="8" x2="18" y2="16"/><line x1="9" y1="12" x2="15" y2="12"/></> },
  { key: 'book',     label: 'Read',     path: <><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></> },
  { key: 'run',      label: 'Exercise', path: <><circle cx="13" cy="4" r="1" fill="currentColor" stroke="none"/><path d="M7 21l4-8 2 2 3-4"/><path d="M14 8l-2 4-2-1-3 4"/></> },
  { key: 'drop',     label: 'Hydrate',  path: <><path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z"/></> },
  { key: 'sun',      label: 'Morning',  path: <><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></> },
  { key: 'target',   label: 'Focus',    path: <><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2" fill="currentColor" stroke="none"/></> },
  { key: 'bolt',     label: 'Energy',   path: <><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></> },
  { key: 'leaf',     label: 'Growth',   path: <><path d="M17 8C8 10 5.9 16.17 3.82 19.92A5 5 0 0 0 8 21c8.19-2.55 12-13 12-13-2.55 4.6-5 8-8 9"/></> },
  { key: 'heart',    label: 'Health',   path: <><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></> },
  { key: 'fire',     label: 'Streak',   path: <><path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/></> },
  { key: 'star',     label: 'Goal',     path: <><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></> },
];

/* ── Render SVG icon by key ── */
function HabitIconSvg({ iconKey, size = 16, color = 'currentColor' }) {
  const icon = HABIT_ICONS.find(i => i.key === iconKey) ?? HABIT_ICONS[0];
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none"
      stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      {icon.path}
    </svg>
  );
}

/* ── Small flame SVG for streaks ── */
const FlameIcon = ({ size = 12 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>
  </svg>
);

/* ── Circular progress ring ── */
function RingProgress({ value = 0, size = 110, stroke = 8 }) {
  const r    = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const off  = circ * (1 - Math.min(value, 100) / 100);
  return (
    <svg width={size} height={size} style={{ transform: 'rotate(-90deg)', display: 'block' }}>
      <circle cx={size/2} cy={size/2} r={r} fill="none" stroke="var(--border)" strokeWidth={stroke} />
      <circle
        cx={size/2} cy={size/2} r={r} fill="none"
        stroke="var(--accent)" strokeWidth={stroke}
        strokeDasharray={circ} strokeDashoffset={off}
        strokeLinecap="round"
        style={{ transition: 'stroke-dashoffset .5s ease' }}
      />
    </svg>
  );
}

/* ── Badge from streak ── */
function getBadge(streak) {
  if (streak >= 30) return { label: 'Gold',   short: 'G', color: '#f59e0b' };
  if (streak >= 7)  return { label: 'Silver', short: 'S', color: '#94a3b8' };
  if (streak >= 3)  return { label: 'Bronze', short: 'B', color: '#b45309' };
  return null;
}

/* ── Compute streak: consecutive days ending today ── */
function computeStreak(completedDates) {
  if (!completedDates.length) return 0;
  const dateSet = new Set(completedDates);
  let streak = 0;
  for (let i = 0; i < 365; i++) {
    const d  = new Date();
    d.setDate(d.getDate() - i);
    const ds = d.toISOString().slice(0, 10);
    if (dateSet.has(ds)) { streak++; }
    else if (i > 0) break;
  }
  return streak;
}

const todayStr = () => new Date().toISOString().slice(0, 10);

/* ═══════════════════════════════════════════════════════════════════
   HabitsView
═══════════════════════════════════════════════════════════════════ */
export default function HabitsView({ workspace, user, member, allMembers }) {
  const [tab,       setTab]       = useState('today');
  const [habits,    setHabits]    = useState([]);
  const [todayLogs, setTodayLogs] = useState({});
  const [streaks,   setStreaks]   = useState({});
  const [teamData,  setTeamData]  = useState([]);
  const [loading,   setLoading]   = useState(true);

  /* manage form */
  const [showForm,   setShowForm]   = useState(false);
  const [editHabit,  setEditHabit]  = useState(null);
  const [formName,   setFormName]   = useState('');
  const [formDesc,   setFormDesc]   = useState('');
  const [formColor,  setFormColor]  = useState('#3b82f6');
  const [formIcon,   setFormIcon]   = useState('check');
  const [formIsTeam, setFormIsTeam] = useState(false);
  const [formFreq,   setFormFreq]   = useState('daily');
  const [saving,     setSaving]     = useState(false);

  const wsId  = workspace?.id;
  const today = todayStr();

  /* ── Load habits + logs + streaks ── */
  const loadHabits = useCallback(async () => {
    if (!wsId || !user?.id) return;
    setLoading(true);

    const { data: myHabits } = await supabase
      .from('habits')
      .select('*')
      .eq('workspace_id', wsId)
      .eq('user_id', user.id)
      .eq('is_archived', false)
      .order('created_at');

    setHabits(myHabits ?? []);

    const ids = (myHabits ?? []).map(h => h.id);
    if (ids.length > 0) {
      const { data: logs } = await supabase
        .from('habit_logs')
        .select('habit_id, completed')
        .eq('user_id', user.id)
        .eq('date', today)
        .in('habit_id', ids);

      const logMap = {};
      (logs ?? []).forEach(l => { logMap[l.habit_id] = l.completed; });
      setTodayLogs(logMap);

      const since = new Date(Date.now() - 60 * 86400_000).toISOString().slice(0, 10);
      const { data: recentLogs } = await supabase
        .from('habit_logs')
        .select('habit_id, date')
        .eq('user_id', user.id)
        .eq('completed', true)
        .gte('date', since)
        .in('habit_id', ids);

      const streakMap = {};
      ids.forEach(hid => {
        const dates = (recentLogs ?? []).filter(l => l.habit_id === hid).map(l => l.date);
        streakMap[hid] = computeStreak(dates);
      });
      setStreaks(streakMap);
    }

    setLoading(false);
  }, [wsId, user?.id, today]);

  /* ── Load team leaderboard ── */
  const loadTeamData = useCallback(async () => {
    if (!wsId || !allMembers?.length) return;

    const { data: allHabits } = await supabase
      .from('habits').select('id, user_id')
      .eq('workspace_id', wsId).eq('is_archived', false);

    const { data: allTodayLogs } = await supabase
      .from('habit_logs').select('user_id, habit_id, completed')
      .eq('workspace_id', wsId).eq('date', today).eq('completed', true);

    const weekAgo = new Date(Date.now() - 7 * 86400_000).toISOString().slice(0, 10);
    const { data: weekLogs } = await supabase
      .from('habit_logs').select('user_id, habit_id, date')
      .eq('workspace_id', wsId).gte('date', weekAgo).eq('completed', true);

    const result = allMembers
      .map(m => {
        const mHabits      = (allHabits ?? []).filter(h => h.user_id === m.user_id);
        const mToday       = (allTodayLogs ?? []).filter(l => l.user_id === m.user_id);
        const mWeek        = (weekLogs ?? []).filter(l => l.user_id === m.user_id);
        const totalToday   = mHabits.length;
        const doneToday    = mToday.length;
        const weekPossible = totalToday * 7;
        const weekPct      = weekPossible > 0 ? Math.round((mWeek.length / weekPossible) * 100) : 0;
        let maxStreak = 0;
        mHabits.forEach(h => {
          const dates = mWeek.filter(l => l.habit_id === h.id).map(l => l.date);
          const s = computeStreak(dates);
          if (s > maxStreak) maxStreak = s;
        });
        return { member: m, doneToday, totalToday, weekPct, streak: maxStreak };
      })
      .filter(d => d.totalToday > 0)
      .sort((a, b) => b.doneToday - a.doneToday || b.weekPct - a.weekPct);

    setTeamData(result);
  }, [wsId, allMembers, today]);

  useEffect(() => { loadHabits(); }, [loadHabits]);
  useEffect(() => { if (tab === 'team') loadTeamData(); }, [tab, loadTeamData]);

  /* ── Toggle completion ── */
  const toggleHabit = async (habit) => {
    const now = !todayLogs[habit.id];
    setTodayLogs(prev => ({ ...prev, [habit.id]: now }));
    if (now) {
      setStreaks(prev => ({ ...prev, [habit.id]: (prev[habit.id] || 0) + 1 }));
      await supabase.from('habit_logs').upsert({
        habit_id: habit.id, user_id: user.id,
        workspace_id: wsId, date: today, completed: true,
      }, { onConflict: 'habit_id,user_id,date' });
    } else {
      await supabase.from('habit_logs').delete()
        .eq('habit_id', habit.id).eq('user_id', user.id).eq('date', today);
      loadHabits();
    }
  };

  /* ── Save habit ── */
  const saveHabit = async () => {
    if (!formName.trim()) return;
    setSaving(true);
    const payload = {
      workspace_id: wsId, user_id: user.id,
      name: formName.trim(), description: formDesc.trim(),
      color: formColor, icon: formIcon,
      is_team: formIsTeam, frequency: formFreq,
    };
    if (editHabit) {
      await supabase.from('habits').update(payload).eq('id', editHabit.id);
    } else {
      await supabase.from('habits').insert(payload);
    }
    setSaving(false);
    resetForm();
    loadHabits();
  };

  const deleteHabit = async (h) => {
    if (!window.confirm(`Delete habit "${h.name}"?`)) return;
    await supabase.from('habits').update({ is_archived: true }).eq('id', h.id);
    setHabits(prev => prev.filter(x => x.id !== h.id));
  };

  const resetForm = () => {
    setShowForm(false); setEditHabit(null);
    setFormName(''); setFormDesc(''); setFormColor('#3b82f6');
    setFormIcon('check'); setFormIsTeam(false); setFormFreq('daily');
  };

  const startEdit = (h) => {
    setEditHabit(h);
    setFormName(h.name); setFormDesc(h.description || '');
    setFormColor(h.color || '#3b82f6'); setFormIcon(h.icon || 'check');
    setFormIsTeam(!!h.is_team); setFormFreq(h.frequency || 'daily');
    setShowForm(true);
  };

  const completed  = habits.filter(h => todayLogs[h.id]).length;
  const progress   = habits.length > 0 ? Math.round((completed / habits.length) * 100) : 0;
  const motivLabel = progress === 100 ? 'All done today!'
                   : progress >= 75   ? 'Almost there!'
                   : progress >= 50   ? 'Keep the momentum!'
                   : progress > 0     ? 'Good start!'
                   : "Let's build today's streak";
  const todayLabel = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });

  if (loading) {
    return <div className="habits-loading"><div className="spinner" />Loading habits…</div>;
  }

  return (
    <div className="habits-wrap">

      {/* ── Header ── */}
      <div className="habits-header">
        <div>
          <div className="habits-title">Habits</div>
          <div className="habits-date">{todayLabel}</div>
        </div>
        <div className="habits-tabs">
          {['today', 'team', 'manage'].map(t => (
            <button key={t} className={`habits-tab${tab === t ? ' active' : ''}`} onClick={() => setTab(t)}>
              {t === 'today' ? 'Today' : t === 'team' ? 'Team' : 'Manage'}
            </button>
          ))}
        </div>
        {tab === 'manage' && (
          <button className="btn btn-primary"
            style={{ marginLeft: 'auto', gap: 6, fontSize: 12, padding: '6px 14px' }}
            onClick={() => { resetForm(); setShowForm(true); }}>
            + Add Habit
          </button>
        )}
      </div>

      {/* ══════════════ TODAY TAB ══════════════ */}
      {tab === 'today' && (
        <div className="habits-today">
          <div className="habits-progress-card">
            <div style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              <RingProgress value={progress} />
              <div style={{ position: 'absolute', textAlign: 'center', pointerEvents: 'none' }}>
                <div style={{ fontSize: 22, fontWeight: 700, lineHeight: 1 }}>{progress}%</div>
                <div style={{ fontSize: 10, color: 'var(--text3)', marginTop: 2 }}>{completed}/{habits.length}</div>
              </div>
            </div>
            <div className="habits-progress-info">
              <div className="habits-progress-label">{motivLabel}</div>
              <div className="habits-progress-sub">{completed} of {habits.length} habits completed today</div>
              {progress === 100 && habits.length > 0 && (
                <div style={{ marginTop: 6, fontSize: 11, color: 'var(--green)', fontWeight: 600 }}>
                  Perfect day! Keep the streak alive tomorrow.
                </div>
              )}
            </div>
          </div>

          {habits.length === 0 ? (
            <div className="habits-empty">
              <div style={{ color: 'var(--text3)', opacity: 0.4 }}><HabitIconSvg iconKey="target" size={48} /></div>
              <div style={{ fontWeight: 600, marginTop: 10 }}>No habits yet</div>
              <div style={{ fontSize: 12, color: 'var(--text3)', marginTop: 4 }}>Go to <strong>Manage</strong> to create your first habit</div>
            </div>
          ) : (
            <div className="habits-list">
              {habits.map(h => {
                const done   = !!todayLogs[h.id];
                const streak = streaks[h.id] || 0;
                const badge  = getBadge(streak);
                const color  = h.color || 'var(--accent)';
                return (
                  <div key={h.id} className={`habit-item${done ? ' done' : ''}`} onClick={() => toggleHabit(h)}>
                    <div className="habit-check" style={{ borderColor: color, background: done ? color : 'transparent' }}>
                      {done && <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>}
                    </div>
                    <div className="habit-icon" style={{ background: color + '20', color }}>
                      <HabitIconSvg iconKey={h.icon || 'check'} size={15} />
                    </div>
                    <div className="habit-info">
                      <div className="habit-name">{h.name}</div>
                      {h.description && <div className="habit-desc">{h.description}</div>}
                    </div>
                    {streak > 0 && (
                      <div className="habit-streak">
                        <FlameIcon size={12} />
                        <span className="habit-streak-count">{streak}d</span>
                        {badge && (
                          <span className="habit-badge-pill" style={{ background: badge.color + '22', color: badge.color }}>
                            {badge.label}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ══════════════ TEAM TAB ══════════════ */}
      {tab === 'team' && (
        <div className="habits-team">
          <div className="habits-section-label">Team Leaderboard · Today</div>
          {teamData.length === 0 ? (
            <div className="habits-empty">
              <div style={{ color: 'var(--text3)', opacity: 0.4 }}><HabitIconSvg iconKey="heart" size={40} /></div>
              <div style={{ fontWeight: 600, marginTop: 10 }}>No team data yet</div>
              <div style={{ fontSize: 12, color: 'var(--text3)', marginTop: 4 }}>Team members need to add habits first</div>
            </div>
          ) : (
            <div className="habits-leaderboard">
              {teamData.map((row, idx) => {
                const pct   = row.totalToday > 0 ? Math.round((row.doneToday / row.totalToday) * 100) : 0;
                const badge = getBadge(row.streak);
                return (
                  <div key={row.member.user_id} className={`habit-lb-row${idx < 3 ? ' top' : ''}`}>
                    <div className="habit-lb-rank">
                      <span style={{ fontSize: 11, fontWeight: 700, fontFamily: 'var(--mono)', color: idx === 0 ? '#f59e0b' : idx === 1 ? '#94a3b8' : idx === 2 ? '#b45309' : 'var(--text3)' }}>
                        #{idx + 1}
                      </span>
                    </div>
                    <div className="habit-lb-name">{row.member.full_name || row.member.email || 'Member'}</div>
                    <div className="habit-lb-bar"><div className="habit-lb-fill" style={{ width: `${pct}%` }} /></div>
                    <div className="habit-lb-pct">{pct}%</div>
                    <div className="habit-lb-streak">
                      {row.streak > 0 && (
                        <>
                          <FlameIcon size={11} />
                          <span style={{ fontSize: 11, fontWeight: 600 }}>{row.streak}d</span>
                          {badge && <span className="habit-badge-pill" style={{ background: badge.color + '22', color: badge.color, marginLeft: 2 }}>{badge.short}</span>}
                        </>
                      )}
                    </div>
                    <div className="habit-lb-week">
                      <span style={{ fontSize: 10, color: 'var(--text3)' }}>7d </span>
                      <span style={{ fontSize: 11, fontWeight: 600, color: row.weekPct >= 80 ? 'var(--green)' : row.weekPct >= 50 ? 'var(--accent)' : 'var(--text3)' }}>
                        {row.weekPct}%
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ══════════════ MANAGE TAB ══════════════ */}
      {tab === 'manage' && (
        <div className="habits-manage">
          {showForm && (
            <div className="habit-form-card">
              <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 14 }}>
                {editHabit ? 'Edit Habit' : 'New Habit'}
              </div>

              {/* Icon preview + name */}
              <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
                <div style={{ width: 36, height: 36, display: 'flex', alignItems: 'center', justifyContent: 'center', background: formColor + '20', border: `1px solid ${formColor}40`, borderRadius: 8, color: formColor, flexShrink: 0 }}>
                  <HabitIconSvg iconKey={formIcon} size={16} />
                </div>
                <input className="finput" style={{ flex: 1 }} placeholder="Habit name (e.g. Drink 8 glasses of water)"
                  value={formName} onChange={e => setFormName(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && saveHabit()} autoFocus />
              </div>

              <input className="finput" style={{ marginBottom: 12 }} placeholder="Description (optional)"
                value={formDesc} onChange={e => setFormDesc(e.target.value)} />

              {/* Icon picker */}
              <div style={{ fontSize: 11, color: 'var(--text3)', marginBottom: 6 }}>Icon</div>
              <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginBottom: 14 }}>
                {HABIT_ICONS.map(ic => (
                  <button key={ic.key} title={ic.label}
                    style={{
                      width: 34, height: 34, borderRadius: 7, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
                      border: `1.5px solid ${formIcon === ic.key ? formColor : 'var(--border)'}`,
                      background: formIcon === ic.key ? formColor + '18' : 'transparent',
                      color: formIcon === ic.key ? formColor : 'var(--text3)',
                    }}
                    onClick={() => setFormIcon(ic.key)}>
                    <HabitIconSvg iconKey={ic.key} size={15} />
                  </button>
                ))}
              </div>

              {/* Color picker */}
              <div style={{ fontSize: 11, color: 'var(--text3)', marginBottom: 6 }}>Color</div>
              <div style={{ display: 'flex', gap: 6, marginBottom: 14 }}>
                {HABIT_COLORS.map(c => (
                  <button key={c} style={{ width: 20, height: 20, borderRadius: '50%', background: c, cursor: 'pointer', border: `2.5px solid ${formColor === c ? 'var(--text)' : 'transparent'}`, outline: `1.5px solid ${formColor === c ? c : 'transparent'}`, outlineOffset: 1 }}
                    onClick={() => setFormColor(c)} />
                ))}
              </div>

              {/* Frequency */}
              <div style={{ fontSize: 11, color: 'var(--text3)', marginBottom: 6 }}>Frequency</div>
              <div style={{ display: 'flex', gap: 6, marginBottom: 14 }}>
                {['daily', 'weekdays', 'weekly'].map(f => (
                  <button key={f} style={{ fontSize: 12, padding: '5px 12px', borderRadius: 6, cursor: 'pointer', border: `1px solid ${formFreq === f ? 'var(--accent)' : 'var(--border)'}`, background: formFreq === f ? 'var(--accent-bg)' : 'transparent', color: formFreq === f ? 'var(--accent)' : 'var(--text2)', fontWeight: formFreq === f ? 600 : 400 }}
                    onClick={() => setFormFreq(f)}>
                    {f.charAt(0).toUpperCase() + f.slice(1)}
                  </button>
                ))}
              </div>

              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, marginBottom: 16, cursor: 'pointer' }}>
                <input type="checkbox" checked={formIsTeam} onChange={e => setFormIsTeam(e.target.checked)} />
                Visible to team (shows on Team leaderboard)
              </label>

              <div style={{ display: 'flex', gap: 8 }}>
                <button className="btn btn-primary" style={{ fontSize: 12, padding: '6px 18px' }} onClick={saveHabit} disabled={saving}>
                  {saving ? 'Saving…' : editHabit ? 'Save Changes' : 'Create Habit'}
                </button>
                <button className="btn btn-ghost" style={{ fontSize: 12, padding: '6px 14px' }} onClick={resetForm}>Cancel</button>
              </div>
            </div>
          )}

          {habits.length === 0 ? (
            <div className="habits-empty">
              <div style={{ color: 'var(--text3)', opacity: 0.4 }}><HabitIconSvg iconKey="target" size={48} /></div>
              <div style={{ fontWeight: 600, marginTop: 10 }}>No habits yet</div>
              <div style={{ fontSize: 12, color: 'var(--text3)', marginTop: 4 }}>Click "+ Add Habit" above to get started</div>
            </div>
          ) : (
            <div className="habits-manage-list">
              {habits.map(h => (
                <div key={h.id} className="habit-manage-row">
                  <div className="habit-icon" style={{ background: (h.color || 'var(--accent)') + '20', color: h.color || 'var(--accent)', flexShrink: 0 }}>
                    <HabitIconSvg iconKey={h.icon || 'check'} size={15} />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 500 }}>{h.name}</div>
                    <div style={{ fontSize: 11, color: 'var(--text3)', marginTop: 1 }}>
                      {h.frequency}{h.description && ` · ${h.description}`}
                    </div>
                  </div>
                  <div style={{ width: 8, height: 8, borderRadius: '50%', background: h.color || 'var(--accent)', flexShrink: 0 }} />
                  {h.is_team && <span style={{ fontSize: 9, background: 'var(--accent-bg)', color: 'var(--accent)', borderRadius: 4, padding: '1px 5px', fontWeight: 700 }}>TEAM</span>}
                  <button className="ibtn" style={{ padding: '4px 10px', borderRadius: 6, background: 'var(--surface2)', border: '1px solid var(--border)', fontSize: 11 }} onClick={() => startEdit(h)}>Edit</button>
                  <button className="ibtn" style={{ padding: '4px 10px', borderRadius: 6, fontSize: 11, color: 'var(--red)' }} onClick={() => deleteHabit(h)}>Delete</button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
