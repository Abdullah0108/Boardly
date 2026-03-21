import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

/**
 * DELETE /api/calendar/google/disconnect
 * Body: { userId }
 *
 * Revokes the Google OAuth token and removes the stored credentials.
 */
export async function DELETE(request) {
  const body = await request.json().catch(() => null);
  const userId = body?.userId;

  if (!userId) {
    return NextResponse.json({ error: 'Missing userId' }, { status: 400 });
  }

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
  );

  // Fetch current tokens so we can revoke with Google
  const { data: row } = await supabase
    .from('google_calendar_tokens')
    .select('access_token, refresh_token')
    .eq('user_id', userId)
    .maybeSingle();

  if (row) {
    // Revoke the token with Google (best-effort — don't fail if this errors)
    const revokeToken = row.refresh_token || row.access_token;
    fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(revokeToken)}`, {
      method: 'POST',
    }).catch(() => {});
  }

  // Delete the stored tokens
  await supabase
    .from('google_calendar_tokens')
    .delete()
    .eq('user_id', userId);

  return NextResponse.json({ disconnected: true });
}
