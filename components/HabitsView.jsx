'use client';

import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/lib/supabase';

const HABIT_COLORS = ['#3b82f6','#10b981','#f59e0b','#ef4444','#8b5cf6','#ec4899','#06b6d4','#84cc16'];
const HABIT_ICONS  = ['✓','💪','📚','🏃','💧','🧘','🎯','⚡','🌱','❤️','🔥','⭐'];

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
  if (streak >= 30) return { emoji: '🥇', label: 'Gold',   color: '#f59e0b' };
  if (streak >= 7)  return { emoji: '🥈', label: 'Silver', color: '#94a3b8' };
  if (streak >= 3)  return { emoji: '🥉', label: 'Bronze', color: '#b45309' };
  return null;
}

/* ── Compute streak: consecutive days ending today with a completed log ── */
function computeStreak(completedDates) {
  if (!completedDates.length) return 0;
  const dateSet = new Set(completedDates);
  let streak = 0;
  for (let i = 0; i < 365; i++) {
    const d  = new Date();
    d.setDate(d.getDate() - i);
    const ds = d.toISOString().slice(0, 10);
    if (dateSet.has(ds)) { streak++; }
    else if (i > 0) break; // gap — stop
  }
  return streak;
}

/* ── today string ── */
const todayStr = () => new Date().toISOString().slice(0, 10);

/* ═══════════════════════════════════════════════════════════════════
   HabitsView
═══════════════════════════════════════════════════════════════════ */
export default function HabitsView({ workspace, user, member, allMembers }) {
  const [tab,       setTab]       = useState('today');   // 'today' | 'team' | 'manage'
  const [habits,    setHabits]    = useState([]);
  const [todayLogs, setTodayLogs] = useState({});        // { [habit_id]: boolean }
  const [streaks,   setStreaks]   = useState({});        // { [habit_id]: number }
  const [teamData,  setTeamData]  = useState([]);
  const [loading,   setLoading]   = useState(true);

  /* manage form */
  const [showForm,    setShowForm]    = useState(false);
  const [editHabit,   setEditHabit]   = useState(null);
  const [formName,    setFormName]    = useState('');
  const [formDesc,    setFormDesc]    = useState('');
  const [formColor,   setFormColor]   = useState('#3b82f6');
  const [formIcon,    setFormIcon]    = useState('✓');
  const [formIsTeam,  setFormIsTeam]  = useState(false);
  const [formFreq,    setFormFreq]    = useState('daily');
  const [saving,      setSaving]      = useState(false);

  const wsId  = workspace?.id;
  const today = todayStr();

  /* ── Load my habits + today's logs + streaks ── */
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
      /* today's logs */
      const { data: logs } = await supabase
        .from('habit_logs')
        .select('habit_id, completed')
        .eq('user_id', user.id)
        .eq('date', today)
        .in('habit_id', ids);

      const logMap = {};
      (logs ?? []).forEach(l => { logMap[l.habit_id] = l.completed; });
      setTodayLogs(logMap);

      /* streaks (last 60 days) */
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

  /* ── Load team leaderboard data ── */
  const loadTeamData = useCallback(async () => {
    if (!wsId || !allMembers?.length) return;

    const { data: allHabits } = await supabase
      .from('habits')
      .select('id, user_id')
      .eq('workspace_id', wsId)
      .eq('is_archived', false);

    const { data: allTodayLogs } = await supabase
      .from('habit_logs')
      .select('user_id, habit_id, completed')
      .eq('workspace_id', wsId)
      .eq('date', today)
      .eq('completed', true);

    const weekAgo = new Date(Date.now() - 7 * 86400_000).toISOString().slice(0, 10);
    const { data: weekLogs } = await supabase
      .from('habit_logs')
      .select('user_id, habit_id, date')
      .eq('workspace_id', wsId)
      .gte('date', weekAgo)
      .eq('completed', true);

    const result = allMembers
      .map(m => {
        const mHabits     = (allHabits ?? []).filter(h => h.user_id === m.user_id);
        const mToday      = (allTodayLogs ?? []).filter(l => l.user_id === m.user_id);
        const mWeek       = (weekLogs ?? []).filter(l => l.user_id === m.user_id);
        const totalToday  = mHabits.length;
        const doneToday   = mToday.length;
        const weekPossible = totalToday * 7;
        const weekPct     = weekPossible > 0 ? Math.round((mWeek.length / weekPossible) * 100) : 0;

        /* best streak across all habits */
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

  useEffect(() => { loadHabits(); },   [loadHabits]);
  useEffect(() => { if (tab === 'team') loadTeamData(); }, [tab, loadTeamData]);

  /* ── Toggle completion ── */
  const toggleHabit = async (habit) => {
    const was = !!todayLogs[habit.id];
    const now = !was;
    setTodayLogs(prev => ({ ...prev, [habit.id]: now }));

    if (now) {
      setStreaks(prev => ({ ...prev, [habit.id]: (prev[habit.id] || 0) + 1 }));
      await supabase.from('habit_logs').upsert({
        habit_id: habit.id, user_id: user.id,
        workspace_id: wsId, date: today, completed: true,
      }, { onConflict: 'habit_id,user_id,date' });
    } else {
      await supabase.from('habit_logs')
        .delete()
        .eq('habit_id', habit.id)
        .eq('user_id', user.id)
        .eq('date', today);
      loadHabits();
    }
  };

  /* ── Save habit (create / update) ── */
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

  /* ── Delete habit ── */
  const deleteHabit = async (h) => {
    if (!window.confirm(`Delete habit "${h.name}"?`)) return;
    await supabase.from('habits').update({ is_archived: true }).eq('id', h.id);
    setHabits(prev => prev.filter(x => x.id !== h.id));
  };

  /* ── Form helpers ── */
  const resetForm = () => {
    setShowForm(false); setEditHabit(null);
    setFormName(''); setFormDesc(''); setFormColor('#3b82f6');
    setFormIcon('✓'); setFormIsTeam(false); setFormFreq('daily');
  };
  const startEdit = (h) => {
    setEditHabit(h);
    setFormName(h.name); setFormDesc(h.description || '');
    setFormColor(h.color || '#3b82f6'); setFormIcon(h.icon || '✓');
    setFormIsTeam(!!h.is_team); setFormFreq(h.frequency || 'daily');
    setShowForm(true);
  };

  /* ── Derived ── */
  const completed   = habits.filter(h => todayLogs[h.id]).length;
  const progress    = habits.length > 0 ? Math.round((completed / habits.length) * 100) : 0;
  const todayLabel  = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
  const motivText   = progress === 100 ? '🎉 All done today!'
                    : progress >= 75    ? '💪 Almost there!'
                    : progress >= 50    ? '⚡ Keep the momentum!'
                    : progress > 0      ? '🌱 Good start!'
                    : '🌅 Let\'s build today\'s streak';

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
            <button
              key={t}
              className={`habits-tab${tab === t ? ' active' : ''}`}
              onClick={() => setTab(t)}
            >
              {t === 'today' ? 'Today' : t === 'team' ? 'Team' : 'Manage'}
            </button>
          ))}
        </div>

        {tab === 'manage' && (
          <button
            className="btn btn-primary"
            style={{ marginLeft: 'auto', gap: 6, fontSize: 12, padding: '6px 14px' }}
            onClick={() => { resetForm(); setShowForm(true); }}
          >
            + Add Habit
          </button>
        )}
      </div>

      {/* ══════════════ TODAY TAB ══════════════ */}
      {tab === 'today' && (
        <div className="habits-today">

          {/* Progress ring card */}
          <div className="habits-progress-card">
            <div style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              <RingProgress value={progress} />
              <div style={{ position: 'absolute', textAlign: 'center', pointerEvents: 'none' }}>
                <div style={{ fontSize: 22, fontWeight: 700, lineHeight: 1 }}>{progress}%</div>
                <div style={{ fontSize: 10, color: 'var(--text3)', marginTop: 2 }}>{completed}/{habits.length}</div>
              </div>
            </div>
            <div className="habits-progress-info">
              <div className="habits-progress-label">{motivText}</div>
              <div className="habits-progress-sub">{completed} of {habits.length} habits completed today</div>
              {progress === 100 && habits.length > 0 && (
                <div style={{ marginTop: 6, fontSize: 11, color: 'var(--green)', fontWeight: 600 }}>
                  Perfect day! Keep the streak alive tomorrow.
                </div>
              )}
            </div>
          </div>

          {/* Habit checklist */}
          {habits.length === 0 ? (
            <div className="habits-empty">
              <div style={{ fontSize: 36 }}>🎯</div>
              <div style={{ fontWeight: 600, marginTop: 10 }}>No habits yet</div>
              <div style={{ fontSize: 12, color: 'var(--text3)', marginTop: 4 }}>
                Go to <strong>Manage</strong> to create your first habit
              </div>
            </div>
          ) : (
            <div className="habits-list">
              {habits.map(h => {
                const done   = !!todayLogs[h.id];
                const streak = streaks[h.id] || 0;
                const badge  = getBadge(streak);
                const color  = h.color || 'var(--accent)';
                return (
                  <div
                    key={h.id}
                    className={`habit-item${done ? ' done' : ''}`}
                    onClick={() => toggleHabit(h)}
                  >
                    {/* Checkbox */}
                    <div className="habit-check" style={{ borderColor: color, background: done ? color : 'transparent' }}>
                      {done && (
                        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
                          <polyline points="20 6 9 17 4 12"/>
                        </svg>
                      )}
                    </div>

                    {/* Icon */}
                    <div className="habit-icon" style={{ background: color + '22' }}>
                      {h.icon || '✓'}
                    </div>

                    {/* Name + desc */}
                    <div className="habit-info">
                      <div className="habit-name">{h.name}</div>
                      {h.description && <div className="habit-desc">{h.description}</div>}
                    </div>

                    {/* Streak */}
                    {streak > 0 && (
                      <div className="habit-streak">
                        <span className="habit-streak-flame">🔥</span>
                        <span className="habit-streak-count">{streak}d</span>
                        {badge && <span className="habit-badge" title={`${badge.label} streak`} style={{ color: badge.color }}>{badge.emoji}</span>}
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
              <div style={{ fontSize: 32 }}>👥</div>
              <div style={{ fontWeight: 600, marginTop: 10 }}>No team data yet</div>
              <div style={{ fontSize: 12, color: 'var(--text3)', marginTop: 4 }}>
                Team members need to add habits first
              </div>
            </div>
          ) : (
            <div className="habits-leaderboard">
              {teamData.map((row, idx) => {
                const pct   = row.totalToday > 0 ? Math.round((row.doneToday / row.totalToday) * 100) : 0;
                const badge = getBadge(row.streak);
                const rank  = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : null;
                return (
                  <div key={row.member.user_id} className={`habit-lb-row${idx < 3 ? ' top' : ''}`}>
                    <div className="habit-lb-rank">
                      {rank ?? <span style={{ fontSize: 11, color: 'var(--text3)', fontFamily: 'var(--mono)' }}>#{idx + 1}</span>}
                    </div>
                    <div className="habit-lb-name">
                      {row.member.full_name || row.member.email || 'Member'}
                    </div>
                    <div className="habit-lb-bar">
                      <div className="habit-lb-fill" style={{ width: `${pct}%` }} />
                    </div>
                    <div className="habit-lb-pct">{pct}%</div>
                    <div className="habit-lb-streak">
                      {row.streak > 0 && <span>🔥 {row.streak}d</span>}
                      {badge && <span style={{ color: badge.color, marginLeft: 2 }}>{badge.emoji}</span>}
                    </div>
                    <div className="habit-lb-week">
                      <span style={{ fontSize: 10, color: 'var(--text3)' }}>7d </span>
                      <span style={{
                        fontSize: 11, fontWeight: 600,
                        color: row.weekPct >= 80 ? 'var(--green)'
                             : row.weekPct >= 50 ? 'var(--accent)'
                             : 'var(--text3)',
                      }}>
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

          {/* Add / Edit form */}
          {showForm && (
            <div className="habit-form-card">
              <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 14 }}>
                {editHabit ? 'Edit Habit' : 'New Habit'}
              </div>

              {/* Icon + Name row */}
              <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
                <div style={{
                  padding: '7px 10px', background: 'var(--surface2)', border: '1px solid var(--border)',
                  borderRadius: 8, fontSize: 18, lineHeight: 1, display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}>
                  {formIcon}
                </div>
                <input
                  className="finput"
                  style={{ flex: 1 }}
                  placeholder="Habit name (e.g. Drink 8 glasses of water)"
                  value={formName}
                  onChange={e => setFormName(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && saveHabit()}
                  autoFocus
                />
              </div>

              <input
                className="finput"
                style={{ marginBottom: 12 }}
                placeholder="Description (optional)"
                value={formDesc}
                onChange={e => setFormDesc(e.target.value)}
              />

              {/* Icon picker */}
              <div style={{ fontSize: 11, color: 'var(--text3)', marginBottom: 5 }}>Icon</div>
              <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginBottom: 12 }}>
                {HABIT_ICONS.map(ic => (
                  <button
                    key={ic}
                    style={{
                      fontSize: 16, padding: '4px 7px', borderRadius: 6, cursor: 'pointer',
                      border: `1px solid ${formIcon === ic ? 'var(--accent)' : 'var(--border)'}`,
                      background: formIcon === ic ? 'var(--accent-bg)' : 'transparent',
                      filter: 'grayscale(1)',
                    }}
                    onClick={() => setFormIcon(ic)}
                  >{ic}</button>
                ))}
              </div>

              {/* Color picker */}
              <div style={{ fontSize: 11, color: 'var(--text3)', marginBottom: 5 }}>Color</div>
              <div style={{ display: 'flex', gap: 6, marginBottom: 12 }}>
                {HABIT_COLORS.map(c => (
                  <button
                    key={c}
                    style={{
                      width: 20, height: 20, borderRadius: '50%', background: c, cursor: 'pointer',
                      border: `2.5px solid ${formColor === c ? 'var(--text)' : 'transparent'}`,
                      outline: `1.5px solid ${formColor === c ? c : 'transparent'}`,
                      outlineOffset: 1,
                    }}
                    onClick={() => setFormColor(c)}
                  />
                ))}
              </div>

              {/* Frequency */}
              <div style={{ fontSize: 11, color: 'var(--text3)', marginBottom: 5 }}>Frequency</div>
              <div style={{ display: 'flex', gap: 6, marginBottom: 12 }}>
                {['daily', 'weekdays', 'weekly'].map(f => (
                  <button
                    key={f}
                    style={{
                      fontSize: 12, padding: '5px 12px', borderRadius: 6, cursor: 'pointer',
                      border: `1px solid ${formFreq === f ? 'var(--accent)' : 'var(--border)'}`,
                      background: formFreq === f ? 'var(--accent-bg)' : 'transparent',
                      color: formFreq === f ? 'var(--accent)' : 'var(--text2)',
                      fontWeight: formFreq === f ? 600 : 400,
                    }}
                    onClick={() => setFormFreq(f)}
                  >
                    {f.charAt(0).toUpperCase() + f.slice(1)}
                  </button>
                ))}
              </div>

              {/* Team toggle */}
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

          {/* Habits list */}
          {habits.length === 0 ? (
            <div className="habits-empty">
              <div style={{ fontSize: 36 }}>🎯</div>
              <div style={{ fontWeight: 600, marginTop: 10 }}>No habits yet</div>
              <div style={{ fontSize: 12, color: 'var(--text3)', marginTop: 4 }}>Click "+ Add Habit" above to get started</div>
            </div>
          ) : (
            <div className="habits-manage-list">
              {habits.map(h => (
                <div key={h.id} className="habit-manage-row">
                  <div className="habit-icon" style={{ background: (h.color || 'var(--accent)') + '22', fontSize: 15, flexShrink: 0 }}>
                    {h.icon || '✓'}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 500 }}>{h.name}</div>
                    <div style={{ fontSize: 11, color: 'var(--text3)', marginTop: 1 }}>
                      {h.frequency}
                      {h.description && ` · ${h.description}`}
                    </div>
                  </div>
                  <div style={{ width: 10, height: 10, borderRadius: '50%', background: h.color || 'var(--accent)', flexShrink: 0 }} />
                  {h.is_team && (
                    <span style={{ fontSize: 9, background: 'var(--accent-bg)', color: 'var(--accent)', borderRadius: 4, padding: '1px 5px', fontWeight: 700, letterSpacing: '.04em' }}>
                      TEAM
                    </span>
                  )}
                  <button
                    className="ibtn"
                    style={{ padding: '4px 10px', borderRadius: 6, background: 'var(--surface2)', border: '1px solid var(--border)', fontSize: 11 }}
                    onClick={() => startEdit(h)}
                  >Edit</button>
                  <button
                    className="ibtn"
                    style={{ padding: '4px 10px', borderRadius: 6, fontSize: 11, color: 'var(--red)' }}
                    onClick={() => deleteHabit(h)}
                  >Delete</button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
