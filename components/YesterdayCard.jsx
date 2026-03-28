'use client';
import { useState } from 'react';
import { IconWrapUp, IconMoon, IconTimer } from '@/components/icons';

const fmtMin = (m) => {
  if (!m) return null;
  const h = Math.floor(m / 60), mins = m % 60;
  if (h && mins) return `${h}h ${mins}m`;
  if (h)         return `${h}h`;
  return `${mins}m`;
};

export default function YesterdayCard({ summary, plan, onStartDay, onDismiss }) {
  const [dismissed, setDismissed] = useState(false);
  if (dismissed) return null;

  const completedCount =
    (summary?.completed_tasks?.length || 0) + (summary?.manual_entries?.length || 0);
  const planItems = (plan?.items || []).filter((it) => it.text);

  return (
    <div className="yesterday-card">
      <div className="yesterday-card-header">
        <span className="yesterday-card-badge">Yesterday → Today</span>
        <button
          className="yesterday-dismiss"
          onClick={() => { setDismissed(true); onDismiss?.(); }}
          title="Dismiss"
        >×</button>
      </div>

      <div className="yesterday-card-body">
        {/* Yesterday's summary */}
        <div className="yesterday-col">
          <div className="yesterday-col-label"><IconWrapUp size={13} />&nbsp;Yesterday</div>

          {completedCount > 0 ? (
            <div className="yesterday-tasks">
              {(summary.completed_tasks || []).slice(0, 4).map((t, i) => (
                <div key={i} className="yesterday-task-row">
                  <span className="yesterday-check">·</span>
                  <span className="yesterday-task-text">{t.text || t}</span>
                </div>
              ))}
              {(summary.manual_entries || []).slice(0, 2).map((e, i) => (
                <div key={`m${i}`} className="yesterday-task-row">
                  <span className="yesterday-check">·</span>
                  <span className="yesterday-task-text">{e}</span>
                </div>
              ))}
              {completedCount > 4 && (
                <div className="yesterday-more">+{completedCount - 4} more</div>
              )}
            </div>
          ) : (
            <div className="yesterday-empty">No tasks recorded</div>
          )}

          {summary?.focus_minutes > 0 && (
            <div className="yesterday-focus">
              <IconTimer size={12} />&nbsp;{fmtMin(summary.focus_minutes)} logged
            </div>
          )}
          {summary?.reflection && (
            <div className="yesterday-reflection">"{summary.reflection}"</div>
          )}
        </div>

        {/* Divider */}
        <div className="yesterday-divider" />

        {/* Today's plan */}
        <div className="yesterday-col">
          <div className="yesterday-col-label"><IconMoon size={13} />&nbsp;Plan for today</div>
          {planItems.length > 0 ? (
            <div className="yesterday-plan-list">
              {planItems.slice(0, 5).map((it, i) => (
                <div key={i} className="yesterday-plan-row">
                  <span className="yesterday-plan-bullet">·</span>
                  <span className="yesterday-plan-text">{it.text}</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="yesterday-empty">No plan recorded</div>
          )}
        </div>
      </div>

      <div className="yesterday-card-footer">
        <button className="wrapup-btn-primary yesterday-start-btn" onClick={onStartDay}>
          Start your day →
        </button>
      </div>
    </div>
  );
}
