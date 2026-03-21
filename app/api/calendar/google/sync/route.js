import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

/**
 * Google Calendar sync route — fetch events FROM Google, push events TO Google.
 *
 * GET  /api/calendar/google/sync?userId=...&timeMin=...&timeMax=...
 *      Fetches the user's Google Calendar events for the given range.
 *
 * POST /api/calendar/google/sync
 *      Body: { userId, event: { title, start_at, end_at, all_day, description, location, gcal_event_id? } }
 *      Creates or updates an event on Google Calendar.
 *      Returns: { gcalEventId }
 *
 * DELETE /api/calendar/google/sync
 *      Body: { userId, gcalEventId }
 *      Deletes an event from Google Calendar.
 *
 * Required env vars:
 *   GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET
 *   NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
 */

function getServiceClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
  );
}

// ── Token management ────────────────────────────────────────────────────────

async function getValidToken(userId) {
  const supabase = getServiceClient();
  const { data: row } = await supabase
    .from('google_calendar_tokens')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();

  if (!row) return { error: 'not_connected' };

  // Refresh if expired (with 60s buffer)
  if (row.token_expiry && new Date(row.token_expiry) < new Date(Date.now() + 60_000)) {
    if (!row.refresh_token) return { error: 'no_refresh_token' };

    const res = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type:    'refresh_token',
        refresh_token: row.refresh_token,
        client_id:     process.env.GOOGLE_CLIENT_ID,
        client_secret: process.env.GOOGLE_CLIENT_SECRET,
      }),
    });

    const refreshed = await res.json();
    if (!refreshed.access_token) return { error: 'refresh_failed' };

    const newExpiry = refreshed.expires_in
      ? new Date(Date.now() + refreshed.expires_in * 1000).toISOString()
      : null;

    await supabase.from('google_calendar_tokens').update({
      access_token: refreshed.access_token,
      token_expiry: newExpiry,
      updated_at:   new Date().toISOString(),
    }).eq('user_id', userId);

    return {
      accessToken:  refreshed.access_token,
      calendarId:   row.calendar_id,
      googleEmail:  row.google_email,
    };
  }

  return {
    accessToken: row.access_token,
    calendarId:  row.calendar_id,
    googleEmail: row.google_email,
    lastSynced:  row.last_synced,
  };
}

// ── GET — Fetch Google Calendar events ──────────────────────────────────────

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const userId  = searchParams.get('userId');
  const timeMin = searchParams.get('timeMin');
  const timeMax = searchParams.get('timeMax');

  if (!userId) {
    return NextResponse.json({ error: 'Missing userId' }, { status: 400 });
  }

  const tokenResult = await getValidToken(userId);
  if (tokenResult.error) {
    return NextResponse.json(
      { connected: false, error: tokenResult.error, events: [] },
      { status: tokenResult.error === 'not_connected' ? 200 : 401 }
    );
  }

  const { accessToken, calendarId, googleEmail, lastSynced } = tokenResult;

  // Build request to Google Calendar API
  const params = new URLSearchParams({
    singleEvents: 'true',
    orderBy:      'startTime',
    maxResults:   '500',
    timeMin:      timeMin || new Date(Date.now() - 30 * 24 * 3600_000).toISOString(),
    timeMax:      timeMax || new Date(Date.now() + 90 * 24 * 3600_000).toISOString(),
  });

  const gRes = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events?${params}`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );

  if (!gRes.ok) {
    const err = await gRes.json();
    return NextResponse.json(
      { connected: true, error: err.error?.message, events: [] },
      { status: gRes.status }
    );
  }

  const data = await gRes.json();

  // Update last_synced timestamp
  await getServiceClient()
    .from('google_calendar_tokens')
    .update({ last_synced: new Date().toISOString(), updated_at: new Date().toISOString() })
    .eq('user_id', userId);

  return NextResponse.json({
    connected:   true,
    googleEmail,
    lastSynced:  lastSynced || null,
    events:      data.items || [],
  });
}

// ── POST — Push event to Google Calendar ────────────────────────────────────

export async function POST(request) {
  const body = await request.json().catch(() => null);
  if (!body?.userId || !body?.event) {
    return NextResponse.json({ error: 'Missing userId or event' }, { status: 400 });
  }

  const { userId, event } = body;

  const tokenResult = await getValidToken(userId);
  if (tokenResult.error) {
    return NextResponse.json({ error: tokenResult.error }, { status: 401 });
  }

  const { accessToken, calendarId } = tokenResult;

  // Transform our event shape → Google Calendar event format
  const gEvent = {
    summary:     event.title || '',
    description: event.description || '',
    location:    event.location || '',
    start: event.all_day
      ? { date: event.start_at?.slice(0, 10) }
      : { dateTime: event.start_at },
    end: event.all_day
      ? { date: event.end_at?.slice(0, 10) }
      : { dateTime: event.end_at },
  };

  const isUpdate  = !!event.gcal_event_id;
  const method    = isUpdate ? 'PUT' : 'POST';
  const endpoint  = isUpdate
    ? `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events/${event.gcal_event_id}`
    : `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events`;

  const gRes = await fetch(endpoint, {
    method,
    headers: {
      Authorization:  `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(gEvent),
  });

  if (!gRes.ok) {
    const err = await gRes.json();
    return NextResponse.json({ error: err.error?.message }, { status: gRes.status });
  }

  const created = await gRes.json();
  return NextResponse.json({ gcalEventId: created.id });
}

// ── DELETE — Remove event from Google Calendar ───────────────────────────────

export async function DELETE(request) {
  const body = await request.json().catch(() => null);
  if (!body?.userId || !body?.gcalEventId) {
    return NextResponse.json({ error: 'Missing userId or gcalEventId' }, { status: 400 });
  }

  const { userId, gcalEventId } = body;

  const tokenResult = await getValidToken(userId);
  if (tokenResult.error) {
    return NextResponse.json({ error: tokenResult.error }, { status: 401 });
  }

  const { accessToken, calendarId } = tokenResult;

  await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events/${gcalEventId}`,
    { method: 'DELETE', headers: { Authorization: `Bearer ${accessToken}` } }
  );

  return NextResponse.json({ deleted: true });
}
