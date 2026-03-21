import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

/**
 * POST /api/calendar/google/save-token
 *
 * Called from AppShell after Google sign-in (Supabase OAuth) to persist
 * the provider_token / provider_refresh_token into google_calendar_tokens.
 *
 * Body: { userId, providerToken, providerRefreshToken, googleEmail }
 */

function getServiceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key);
}

export async function POST(request) {
  let body;
  try { body = await request.json(); } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const { userId, providerToken, providerRefreshToken, googleEmail, workspaceId: wsId } = body;

  if (!userId || !providerToken) {
    return NextResponse.json({ error: 'userId and providerToken are required' }, { status: 400 });
  }

  const supabase = getServiceClient();
  if (!supabase) {
    return NextResponse.json({ error: 'SUPABASE_SERVICE_ROLE_KEY not configured' }, { status: 500 });
  }

  // Resolve workspaceId — use the provided one or fall back to the user's first membership
  let workspaceId = wsId || null;
  if (!workspaceId) {
    const { data: member } = await supabase
      .from('members')
      .select('workspace_id')
      .eq('user_id', userId)
      .limit(1)
      .maybeSingle();
    workspaceId = member?.workspace_id ?? null;
  }

  if (!workspaceId) {
    // User has no workspace yet (just signed up). They'll be auto-linked
    // once they create/join a workspace and the calendar status is re-checked.
    return NextResponse.json({ ok: false, note: 'no_workspace_yet' });
  }

  // Google provider tokens expire in ~1 hour from issue time
  const tokenExpiry = new Date(Date.now() + 3600 * 1000).toISOString();

  const { error } = await supabase.from('google_calendar_tokens').upsert(
    {
      user_id:       userId,
      workspace_id:  workspaceId,
      access_token:  providerToken,
      // Only update refresh_token if we have one (it may be absent on re-auth)
      ...(providerRefreshToken ? { refresh_token: providerRefreshToken } : {}),
      token_expiry:  tokenExpiry,
      google_email:  googleEmail || '',
      calendar_id:   'primary',
      updated_at:    new Date().toISOString(),
    },
    { onConflict: 'user_id' }
  );

  if (error) {
    console.error('[save-token] DB upsert error:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
