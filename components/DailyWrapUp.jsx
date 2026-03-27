'use client';
import { useState, useEffect, useRef } from 'react';
import { supabase } from '@/lib/supabase';
import { IconWrapUp, IconCheckSquare, IconEdit2, IconLightbulb, IconTimer } from '@/components/icons';

/* ─── helpers ─── */
const TODAY = () => new Date().toISOString().slice(0, 10);
const fmtMin = (m) => {
  if (!m) return null;
  const h = Math.floor(m / 60), mins = m % 60;
  if (h && mins) return `${h}h ${mins}m`;
  if (h)         return `${h}h`;
  return `${mins}m`;
};

/* ─────────────────────────────────────────────────────────────────────────────
   DailyWrapUp
   mode prop: 'prompt' (small banner) → caller switches to 'full' after accept
─────────────────────────────────────────────────────────────────────────────*/
export default function DailyWrapUp({ user, workspaceId, member, timeEntries = [], onClose, onDone }) {
  const [step, setStep]                   = useState('prompt'); // prompt | wrapup | plan
  const [completedTodos, setCompletedTodos] = useState([]);
  const [selectedIds, setSelectedIds]     = useState(new Set());
  const [manualEntry, setManualEntry]     = useState('');
  const [manualEntries, setManualEntries] = useState([]);
  const [reflection, setReflection]       = useState('');
  const [planItems, setPlanItems]         = useState([{ text: '', done: false }]);
  const [pendingTodos, setPendingTodos]   = useState([]);
  const [todayFocusMin, setTodayFocusMin] = useState(0);
  const [saving, setSaving]               = useState(false);
  const [autosaved, setAutosaved]         = useState(false);
  const autosaveTimer                     = useRef(null);
  const planInputRefs                     = useRef([]);

  /* ── on mount: fetch data ── */
  useEffect(() => {
    if (!user?.id || !workspaceId) return;
    fetchTodayTodos();
    fetchPendingTodos();
    computeFocusTime();
  }, [user?.id, workspaceId]);

  async function fetchTodayTodos() {
    const today = TODAY();
    const { data } = await supabase
      .from('todos')
      .select('id, text, priority')
      .eq('user_id', user.id)
      .eq('workspace_id', workspaceId)
      .eq('is_done', true)
      .gte('updated_at', today + 'T00:00:00')
      .order('updated_at', { ascending: false })
      .limit(30);
    if (data?.length) {
      setCompletedTodos(data);
      setSelectedIds(new Set(data.map((t) => t.id)));
    }
  }

  async function fetchPendingTodos() {
    const { data } = await supabase
      .from('todos')
      .select('id, text, priority')
      .eq('user_id', user.id)
      .eq('workspace_id', workspaceId)
      .eq('is_done', false)
      .order('created_at', { ascending: false })
      .limit(10);
    setPendingTodos(data || []);
  }

  function computeFocusTime() {
    const today = TODAY();
    const todayEntries = (timeEntries || []).filter((e) =>
      (e.started_at || '').slice(0, 10) === today && !e.is_running
    );
    const totalSec = todayEntries.reduce((sum, e) => {
      if (e.duration_seconds) return sum + e.duration_seconds;
      if (e.started_at && e.stopped_at) {
        return sum + (new Date(e.stopped_at) - new Date(e.started_at)) / 1000;
      }
      return sum;
    }, 0);
    setTodayFocusMin(Math.round(totalSec / 60));
  }

  /* ── autosave draft to sessionStorage ── */
  useEffect(() => {
    if (step === 'prompt') return;
    clearTimeout(autosaveTimer.current);
    autosaveTimer.current = setTimeout(() => {
      sessionStorage.setItem('wrapup_draft', JSON.stringify({
        reflection, planItems, manualEntries, selectedIds: [...selectedIds],
      }));
      setAutosaved(true);
      setTimeout(() => setAutosaved(false), 1500);
    }, 800);
  }, [reflection, planItems, manualEntries, selectedIds, step]);

  /* ── restore draft ── */
  useEffect(() => {
    if (step !== 'wrapup') return;
    try {
      const draft = JSON.parse(sessionStorage.getItem('wrapup_draft') || 'null');
      if (!draft) return;
      if (draft.reflection)    setReflection(draft.reflection);
      if (draft.manualEntries) setManualEntries(draft.manualEntries);
      if (draft.planItems)     setPlanItems(draft.planItems);
      if (draft.selectedIds)   setSelectedIds(new Set(draft.selectedIds));
    } catch {}
  }, [step]);

  /* ── toggle todo selection ── */
  function toggleTodo(id) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }

  /* ── add manual entry ── */
  function addManualEntry() {
    const t = manualEntry.trim();
    if (!t) return;
    setManualEntries((prev) => [...prev, t]);
    setManualEntry('');
  }

  /* ── plan item helpers ── */
  function updatePlanItem(idx, val) {
    setPlanItems((prev) => prev.map((it, i) => i === idx ? { ...it, text: val } : it));
  }
  function addPlanItem() {
    setPlanItems((prev) => [...prev, { text: '', done: false }]);
    setTimeout(() => planInputRefs.current[planInputRefs.current.length - 1]?.focus(), 30);
  }
  function removePlanItem(idx) {
    setPlanItems((prev) => prev.filter((_, i) => i !== idx));
  }
  function addPendingAsPlan(todo) {
    if (planItems.some((it) => it.text === todo.text)) return;
    setPlanItems((prev) => {
      const filtered = prev.filter((it) => it.text.trim());
      return [...filtered, { text: todo.text, done: false, fromTodo: true }];
    });
    setPendingTodos((prev) => prev.filter((t) => t.id !== todo.id));
  }

  /* ── save ── */
  async function handleFinish() {
    if (!user?.id || !workspaceId) return;
    setSaving(true);
    const today = TODAY();

    const selectedTasks = completedTodos
      .filter((t) => selectedIds.has(t.id))
      .map((t) => ({ id: t.id, text: t.text, priority: t.priority || 'none' }));

    // 1. Save daily summary (shareable)
    const summaryPayload = {
      user_id:        user.id,
      workspace_id:   workspaceId,
      date:           today,
      completed_tasks: selectedTasks,
      manual_entries: manualEntries,
      focus_minutes:  todayFocusMin,
      reflection:     reflection.trim() || null,
      updated_at:     new Date().toISOString(),
    };
    await supabase
      .from('daily_summaries')
      .upsert(summaryPayload, { onConflict: 'user_id,workspace_id,date' });

    // 2. Save plan (private) — date = tomorrow
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const tomorrowDate = tomorrow.toISOString().slice(0, 10);
    const validPlanItems = planItems.filter((it) => it.text.trim());
    if (validPlanItems.length) {
      await supabase
        .from('daily_plans')
        .upsert({
          user_id:      user.id,
          workspace_id: workspaceId,
          date:         tomorrowDate,
          items:        validPlanItems,
          updated_at:   new Date().toISOString(),
        }, { onConflict: 'user_id,workspace_id,date' });
    }

    sessionStorage.removeItem('wrapup_draft');
    setSaving(false);
    onDone?.();
    onClose();
  }

  /* ──────────────────────────────────────────────────────────────────────────
     RENDER
  ────────────────────────────────────────────────────────────────────────── */

  /* ── Soft prompt ── */
  if (step === 'prompt') {
    return (
      <div className="wrapup-prompt">
        <div className="wrapup-prompt-left">
          <span className="wrapup-prompt-icon"><IconWrapUp size={22} /></span>
          <div>
            <div className="wrapup-prompt-title">Before you go</div>
            <div className="wrapup-prompt-sub">Want to quickly wrap up your day?</div>
          </div>
        </div>
        <div className="wrapup-prompt-actions">
          <button className="wrapup-btn-primary" onClick={() => setStep('wrapup')}>
            Quick Wrap-Up
          </button>
          <button className="wrapup-btn-ghost" onClick={onClose}>
            Skip
          </button>
        </div>
      </div>
    );
  }

  /* ── Full modal overlay ── */
  return (
    <div className="wrapup-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="wrapup-modal">

        {/* Header */}
        <div className="wrapup-header">
          <div className="wrapup-header-left">
            <span className="wrapup-header-icon"><IconWrapUp size={22} /></span>
            <div>
              <div className="wrapup-header-title">
                {step === 'wrapup' ? 'Daily Wrap-Up' : 'Plan Tomorrow'}
              </div>
              <div className="wrapup-header-sub">
                {step === 'wrapup' ? 'Shareable with your team' : 'Private — only you can see this'}
              </div>
            </div>
          </div>
          <div className="wrapup-step-indicator">
            <span className={`wrapup-step-dot${step === 'wrapup' ? ' active' : ' done'}`} />
            <span className="wrapup-step-line" />
            <span className={`wrapup-step-dot${step === 'plan' ? ' active' : ''}`} />
          </div>
          <button className="wrapup-close-btn" onClick={onClose}>✕</button>
        </div>

        <div className="wrapup-body">

          {/* ── STEP 1: Wrap-Up ── */}
          {step === 'wrapup' && (
            <>
              {/* Completed tasks */}
              <div className="wrapup-section">
                <div className="wrapup-section-label">
                  <IconCheckSquare size={13} /> Tasks completed today
                </div>
                {completedTodos.length === 0 && manualEntries.length === 0 ? (
                  <div className="wrapup-empty-hint">No tasks marked done today yet</div>
                ) : (
                  <div className="wrapup-task-list">
                    {completedTodos.map((t) => (
                      <label key={t.id} className={`wrapup-task-row${selectedIds.has(t.id) ? ' checked' : ''}`}>
                        <input
                          type="checkbox"
                          checked={selectedIds.has(t.id)}
                          onChange={() => toggleTodo(t.id)}
                        />
                        <span className="wrapup-task-text">{t.text}</span>
                        {t.priority && t.priority !== 'none' && (
                          <span className={`wrapup-pri-dot pri-${t.priority}`} />
                        )}
                      </label>
                    ))}
                    {manualEntries.map((e, i) => (
                      <div key={i} className="wrapup-task-row checked">
                        <span className="wrapup-check-icon">✓</span>
                        <span className="wrapup-task-text">{e}</span>
                        <button
                          className="wrapup-rm-btn"
                          onClick={() => setManualEntries((p) => p.filter((_, j) => j !== i))}
                        >✕</button>
                      </div>
                    ))}
                  </div>
                )}
                <div className="wrapup-add-row">
                  <input
                    className="wrapup-add-input"
                    placeholder="+ Add something you worked on…"
                    value={manualEntry}
                    onChange={(e) => setManualEntry(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && addManualEntry()}
                  />
                  {manualEntry.trim() && (
                    <button className="wrapup-add-btn" onClick={addManualEntry}>Add</button>
                  )}
                </div>
              </div>

              {/* Focus time */}
              {todayFocusMin > 0 && (
                <div className="wrapup-focus-banner">
                  <IconTimer size={14} />
                  <span>You logged <strong>{fmtMin(todayFocusMin)}</strong> of work today</span>
                </div>
              )}

              {/* Reflection */}
              <div className="wrapup-section">
                <div className="wrapup-section-label">
                  <IconEdit2 size={13} /> Reflection
                  <span className="wrapup-optional-tag">optional</span>
                </div>
                <textarea
                  className="wrapup-textarea"
                  rows={3}
                  placeholder="Anything you learned, achieved, or want to note?"
                  value={reflection}
                  onChange={(e) => setReflection(e.target.value)}
                />
              </div>

              {autosaved && <div className="wrapup-autosave">Draft saved</div>}
            </>
          )}

          {/* ── STEP 2: Plan Tomorrow ── */}
          {step === 'plan' && (
            <>
              <div className="wrapup-plan-intro">
                What do you want to start with tomorrow?
              </div>

              <div className="wrapup-section">
                <div className="wrapup-plan-list">
                  {planItems.map((item, idx) => (
                    <div key={idx} className="wrapup-plan-row">
                      <span className="wrapup-plan-bullet">·</span>
                      <input
                        ref={(el) => { planInputRefs.current[idx] = el; }}
                        className="wrapup-plan-input"
                        placeholder={
                          idx === 0 ? "What's the first thing tomorrow?" :
                          idx === 1 ? "Anything important to remember?" :
                          "Add more…"
                        }
                        value={item.text}
                        onChange={(e) => updatePlanItem(idx, e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') { e.preventDefault(); addPlanItem(); }
                          if (e.key === 'Backspace' && !item.text && planItems.length > 1) {
                            e.preventDefault(); removePlanItem(idx);
                          }
                        }}
                      />
                      {planItems.length > 1 && (
                        <button className="wrapup-rm-btn" onClick={() => removePlanItem(idx)}>✕</button>
                      )}
                    </div>
                  ))}
                  <button className="wrapup-add-plan-btn" onClick={addPlanItem}>
                    + Add item
                  </button>
                </div>
              </div>

              {/* Smart suggestions: pending todos */}
              {pendingTodos.length > 0 && (
                <div className="wrapup-section wrapup-suggestions">
                  <div className="wrapup-section-label">
                    <IconLightbulb size={13} /> You have {pendingTodos.length} pending task{pendingTodos.length > 1 ? 's' : ''} — add to tomorrow?
                  </div>
                  <div className="wrapup-suggestion-list">
                    {pendingTodos.slice(0, 5).map((t) => {
                      const alreadyAdded = planItems.some((it) => it.text === t.text);
                      return (
                        <div key={t.id} className="wrapup-suggestion-row">
                          <span className="wrapup-suggestion-text">{t.text}</span>
                          <button
                            className={`wrapup-suggestion-add${alreadyAdded ? ' added' : ''}`}
                            onClick={() => !alreadyAdded && addPendingAsPlan(t)}
                            disabled={alreadyAdded}
                          >
                            {alreadyAdded ? '✓ Added' : '+ Add'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {autosaved && <div className="wrapup-autosave">Draft saved</div>}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="wrapup-footer">
          {step === 'wrapup' && (
            <>
              <button className="wrapup-btn-ghost" onClick={onClose}>Skip for now</button>
              <button className="wrapup-btn-secondary" onClick={() => setStep('plan')}>
                Next: Plan Tomorrow →
              </button>
            </>
          )}
          {step === 'plan' && (
            <>
              <button className="wrapup-btn-ghost" onClick={() => setStep('wrapup')}>← Back</button>
              <button
                className="wrapup-btn-primary wrapup-finish-btn"
                onClick={handleFinish}
                disabled={saving}
              >
                {saving ? 'Saving…' : '✓ Finish & Save'}
              </button>
            </>
          )}
        </div>

      </div>
    </div>
  );
}
