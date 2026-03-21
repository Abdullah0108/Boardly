'use client';

import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import { IconPlay, IconStop, IconTimer } from '@/components/icons';

/** Formats elapsed seconds as H:MM:SS or MM:SS */
export function fmtElapsed(seconds) {
  const s = Math.floor(seconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return `${h}:${String(m).padStart(2,'0')}:${String(sec).padStart(2,'0')}`;
  return `${String(m).padStart(2,'0')}:${String(sec).padStart(2,'0')}`;
}

/** Formats decimal minutes as "1h 23m" or "45m" */
export function fmtMinutes(mins) {
  if (!mins || mins <= 0) return '0m';
  const h = Math.floor(mins / 60);
  const m = Math.round(mins % 60);
  if (h > 0 && m > 0) return `${h}h ${m}m`;
  if (h > 0) return `${h}h`;
  return `${m}m`;
}

/**
 * TimerButton — start/stop a timer on a ticket.
 * Props:
 *   ticketId      bigint   — the ticket this timer is for
 *   workspaceId   uuid
 *   userId        uuid
 *   activeTimer   object|null — { id, ticket_id, started_at } from AppShell
 *   onTimerStart  fn(entry)  — called when a new timer starts
 *   onTimerStop   fn(entry)  — called when timer stops
 *   size          'sm'|'md'  — button size variant
 */
export default function TimerButton({
  ticketId,
  workspaceId,
  userId,
  activeTimer,
  onTimerStart,
  onTimerStop,
  size = 'md',
}) {
  const [loading, setLoading] = useState(false);
  const [elapsed, setElapsed] = useState(0);

  // This ticket's timer is running if activeTimer exists and matches ticketId
  const isRunning = activeTimer?.ticket_id === ticketId && activeTimer?.is_running;

  // Count up elapsed seconds while running
  useEffect(() => {
    if (!isRunning || !activeTimer?.started_at) { setElapsed(0); return; }
    const calc = () => {
      const diff = (Date.now() - new Date(activeTimer.started_at).getTime()) / 1000;
      setElapsed(Math.max(0, diff));
    };
    calc();
    const interval = setInterval(calc, 1000);
    return () => clearInterval(interval);
  }, [isRunning, activeTimer?.started_at]);

  const handleClick = useCallback(async (e) => {
    e.stopPropagation(); // Don't open ticket modal
    if (loading) return;
    setLoading(true);

    try {
      if (isRunning) {
        // ── STOP ──
        const now = new Date().toISOString();
        const durationMins = (Date.now() - new Date(activeTimer.started_at).getTime()) / 60000;
        const { data, error } = await supabase
          .from('time_entries')
          .update({
            is_running: false,
            ended_at: now,
            duration_minutes: Math.max(0.01, durationMins),
            updated_at: now,
          })
          .eq('id', activeTimer.id)
          .select()
          .single();
        if (!error && data) onTimerStop?.(data);
      } else {
        // ── START ──
        // Guard: if a different timer is running, stop it first
        if (activeTimer?.is_running) {
          const now = new Date().toISOString();
          const durationMins = (Date.now() - new Date(activeTimer.started_at).getTime()) / 60000;
          await supabase
            .from('time_entries')
            .update({ is_running: false, ended_at: now, duration_minutes: Math.max(0.01, durationMins), updated_at: now })
            .eq('id', activeTimer.id);
          onTimerStop?.({ ...activeTimer, is_running: false });
        }

        const now = new Date().toISOString();
        const { data, error } = await supabase
          .from('time_entries')
          .insert({
            workspace_id: workspaceId,
            user_id: userId,
            ticket_id: ticketId,
            description: '',
            duration_minutes: 0,
            started_at: now,
            is_running: true,
            is_billable: false,
            date: new Date().toISOString().slice(0, 10),
          })
          .select()
          .single();
        if (!error && data) onTimerStart?.(data);
      }
    } finally {
      setLoading(false);
    }
  }, [loading, isRunning, activeTimer, ticketId, workspaceId, userId, onTimerStart, onTimerStop]);

  const label = isRunning ? fmtElapsed(elapsed) : 'Track';

  return (
    <button
      className={`timer-btn${isRunning ? ' running' : ''}`}
      onClick={handleClick}
      disabled={loading}
      title={isRunning ? 'Stop timer' : 'Start timer'}
      style={size === 'sm' ? { padding: '3px 7px', fontSize: 11 } : {}}
    >
      <span className="timer-btn-dot" />
      {isRunning ? <IconStop size={10} /> : <IconPlay size={10} />}
      <span>{loading ? '…' : label}</span>
    </button>
  );
}
