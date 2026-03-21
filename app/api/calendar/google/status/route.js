import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

/**
 * GET /api/calendar/google/status?userId=...
 * Returns the Google Calendar connection status for a user.
 */
export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const userId = searchParams.get('userId');

  if (!userId) {
    return NextResponse.json({ connected: false, error: 'Missing userId' }, { status: 400 });
  }

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
  );

  const { data } = await supabase
    .from('google_calendar_tokens')
    .select('google_email, last_synced, calendar_id, token_expiry')
    .eq('user_id', userId)
    .maybeSingle();

  if (!data) {
    return NextResponse.json({ connected: false });
  }

  return NextResponse.json({
    connected:    true,
    googleEmail:  data.google_email,
    lastSynced:   data.last_synced,
    calendarId:   data.calendar_id,
    tokenExpiry:  data.token_expiry,
  });
}
