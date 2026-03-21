'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '@/lib/supabase';

// ─── Google event → unified shape ────────────────────────────────────────────

export function normalizeGoogleEvent(gev) {
  const isAllDay = !!gev.start?.date && !gev.start?.dateTime;
  const startStr = gev.start?.dateTime || (gev.start?.date + 'T00:00:00');
  const endStr   = gev.end?.dateTime   || (gev.end?.date   + 'T23:59:59');

  return {
    id:          `gcal_${gev.id}`,
    googleId:    gev.id,
    title:       gev.summary || '(No title)',
    type:        'event',
    startAt:     new Date(startStr),
    endAt:       new Date(endStr),
    allDay:      isAllDay,
    color:       '#4285F4', // Google blue
    source:      'google',
    location:    gev.location   || '',
    description: gev.description || '',
    isPrivate:   gev.visibility === 'private',
    htmlLink:    gev.htmlLink   || '',
    raw:         gev,
  };
}

// ─── Hook ────────────────────────────────────────────────────────────────────

/**
 * useGoogleCalendar(userId, workspaceId, rangeStart, rangeEnd)
 *
 * Manages the full Google Calendar integration lifecycle:
 *  - Checks connection status on mount
 *  - Auto-syncs when the date range changes (if connected)
 *  - Provides connect / disconnect / pushEvent / sync actions
 */
export function useGoogleCalendar(userId, workspaceId, rangeStart, rangeEnd) {
  const [connected,    setConnected]    = useState(false);
  const [googleEmail,  setGoogleEmail]  = useState('');
  const [googleEvents, setGoogleEvents] = useState([]);
  const [lastSynced,   setLastSynced]   = useState(null);
  const [statusLoading,setStatusLoading]= useState(true);
  const [syncing,      setSyncing]      = useState(false);
  const [syncError,    setSyncError]    = useState('');

  // Keep a ref so the sync effect doesn't re-run when the function reference changes
  const connectedRef = useRef(connected);
  connectedRef.current = connected;

  // ── Check connection status ──────────────────────────────────────────────
  const checkStatus = useCallback(async () => {
    if (!userId) return;
    try {
      const res  = await fetch(`/api/calendar/google/status?userId=${userId}`);
      const data = await res.json();
      setConnected(data.connected || false);
      setGoogleEmail(data.googleEmail || '');
      if (data.lastSynced) setLastSynced(new Date(data.lastSynced));
    } catch {
      // silently fail — user just won't see Google events
    } finally {
      setStatusLoading(false);
    }
  }, [userId]);

  useEffect(() => { checkStatus(); }, [checkStatus]);

  // ── Handle ?gcal=connected in URL after OAuth redirect ──────────────────
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);

    if (params.get('gcal') === 'connected') {
      // Save the provider_token from the current Supabase session, then check status
      supabase.auth.getSession().then(async ({ data: { session } }) => {
        if (session?.provider_token && session.user?.app_metadata?.provider === 'google') {
          await fetch('/api/calendar/google/save-token', {
            method:  'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              userId:               session.user.id,
              providerToken:        session.provider_token,
              providerRefreshToken: session.provider_refresh_token ?? '',
              googleEmail:          session.user.email ?? '',
              workspaceId,
            }),
          }).catch(() => {});
        }
        checkStatus();
      });

      // Clean URL without reload
      const clean = window.location.pathname + (params.get('view') ? `?view=${params.get('view')}` : '');
      window.history.replaceState({}, '', clean);
    }

    if (params.get('gcal') === 'error') {
      setSyncError('Google Calendar connection failed. Please try again.');
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []); // eslint-disable-line

  // ── Fetch Google events for current range ────────────────────────────────
  const sync = useCallback(async (start, end) => {
    if (!userId || !connectedRef.current) return;
    setSyncing(true);
    setSyncError('');
    try {
      const params = new URLSearchParams({
        userId,
        timeMin: start.toISOString(),
        timeMax: end.toISOString(),
      });
      const res  = await fetch(`/api/calendar/google/sync?${params}`);
      const data = await res.json();

      if (!res.ok || data.error) {
        setSyncError(data.error || 'Sync failed');
        return;
      }

      setGoogleEvents(data.events || []);
      setLastSynced(new Date());
    } catch (e) {
      setSyncError('Network error during sync');
    } finally {
      setSyncing(false);
    }
  }, [userId]);

  // Auto-sync when range changes or connection status changes
  useEffect(() => {
    if (!connected || !rangeStart || !rangeEnd) return;
    sync(rangeStart, rangeEnd);
  }, [connected, rangeStart?.getTime(), rangeEnd?.getTime()]); // eslint-disable-line

  // ── Connect — opens Google OAuth ONLY for calendar tokens (no session change)
  const connect = useCallback(() => {
    if (!userId || !workspaceId) return;
    // Uses the custom route which fetches calendar tokens without replacing the
    // current Supabase session. The callback saves tokens to google_calendar_tokens.
    window.location.href = `/api/calendar/google/auth?userId=${userId}&workspaceId=${workspaceId}`;
  }, [userId, workspaceId]);

  // ── Disconnect ───────────────────────────────────────────────────────────
  const disconnect = useCallback(async () => {
    if (!userId) return;
    await fetch('/api/calendar/google/disconnect', {
      method:  'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({ userId }),
    });
    setConnected(false);
    setGoogleEmail('');
    setGoogleEvents([]);
    setLastSynced(null);
  }, [userId]);

  // ── Push one event to Google Calendar ────────────────────────────────────
  /**
   * @param {object} event  - our calendar_events row shape
   * @returns {{ gcalEventId: string } | { error: string }}
   */
  const pushEvent = useCallback(async (event) => {
    if (!userId || !connected) return { error: 'Not connected' };
    const res  = await fetch('/api/calendar/google/sync', {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({ userId, event }),
    });
    return res.json();
  }, [userId, connected]);

  // ── Delete event from Google Calendar ────────────────────────────────────
  const deleteGoogleEvent = useCallback(async (gcalEventId) => {
    if (!userId || !connected || !gcalEventId) return;
    await fetch('/api/calendar/google/sync', {
      method:  'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({ userId, gcalEventId }),
    });
  }, [userId, connected]);

  // ── Deduplicated + normalized Google events ───────────────────────────────
  // Returns normalized event objects; deduplication against Bordly events
  // is done in CalendarView (filter by gcal_event_id match).
  const normalizedGoogleEvents = googleEvents.map(normalizeGoogleEvent);

  return {
    connected,
    googleEmail,
    googleEvents: normalizedGoogleEvents,
    lastSynced,
    statusLoading,
    syncing,
    syncError,
    sync: () => rangeStart && rangeEnd && sync(rangeStart, rangeEnd),
    connect,
    disconnect,
    pushEvent,
    deleteGoogleEvent,
  };
}
