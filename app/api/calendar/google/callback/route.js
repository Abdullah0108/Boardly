import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { cookies } from 'next/headers';

/**
 * GET /api/calendar/google/callback?code=...&state=...
 *
 * Handles the Google OAuth 2.0 redirect.
 * Exchanges the auth code for access + refresh tokens and stores them in Supabase.
 *
 * Required env vars:
 *   GOOGLE_CLIENT_ID
 *   GOOGLE_CLIENT_SECRET
 *   NEXT_PUBLIC_APP_URL
 *   NEXT_PUBLIC_SUPABASE_URL
 *   SUPABASE_SERVICE_ROLE_KEY   — server-only, bypasses RLS for token storage
 */

// Server-side Supabase client using the service role key (bypasses RLS)
function getServiceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key);
}

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const code       = searchParams.get('code');
  const state      = searchParams.get('state');
  const oauthError = searchParams.get('error');

  const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
  const failUrl    = `${appUrl}/app?gcal=error`;
  const successUrl = `${appUrl}/app?gcal=connected&view=calendar`;

  // ── User denied access
  if (oauthError || !code) {
    return NextResponse.redirect(failUrl);
  }

  // ── Verify state cookie matches (CSRF protection)
  const cookieStore = await cookies();
  const storedState = cookieStore.get('gcal_oauth_state')?.value;
  if (!storedState || storedState !== state) {
    console.error('[gcal callback] State mismatch — possible CSRF');
    return NextResponse.redirect(failUrl);
  }

  // ── Decode state payload
  let stateData;
  try {
    stateData = JSON.parse(Buffer.from(state, 'base64url').toString('utf-8'));
  } catch {
    return NextResponse.redirect(failUrl);
  }
  const { userId, workspaceId } = stateData;
  if (!userId || !workspaceId) return NextResponse.redirect(failUrl);

  // ── Exchange code for tokens
  const redirectUri = `${appUrl}/api/calendar/google/callback`;
  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id:     process.env.GOOGLE_CLIENT_ID,
      client_secret: process.env.GOOGLE_CLIENT_SECRET,
      redirect_uri:  redirectUri,
      grant_type:    'authorization_code',
    }),
  });

  const tokens = await tokenRes.json();
  if (!tokens.access_token) {
    console.error('[gcal callback] Token exchange failed:', tokens);
    return NextResponse.redirect(failUrl);
  }

  // ── Fetch Google user info (to get their email)
  const userRes  = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
    headers: { Authorization: `Bearer ${tokens.access_token}` },
  });
  const userInfo = await userRes.json();

  // ── Store tokens in Supabase (service role bypasses RLS)
  const supabase = getServiceClient();
  if (!supabase) {
    console.error('[gcal callback] SUPABASE_SERVICE_ROLE_KEY not configured');
    return NextResponse.redirect(failUrl);
  }

  const tokenExpiry = tokens.expires_in
    ? new Date(Date.now() + tokens.expires_in * 1000).toISOString()
    : null;

  const { error: dbErr } = await supabase.from('google_calendar_tokens').upsert(
    {
      user_id:       userId,
      workspace_id:  workspaceId,
      access_token:  tokens.access_token,
      refresh_token: tokens.refresh_token || null,
      token_expiry:  tokenExpiry,
      google_email:  userInfo.email || '',
      calendar_id:   'primary',
      updated_at:    new Date().toISOString(),
    },
    { onConflict: 'user_id' }
  );

  if (dbErr) {
    console.error('[gcal callback] DB upsert error:', dbErr);
    return NextResponse.redirect(failUrl);
  }

  // ── Clear the state cookie and redirect back to app
  const response = NextResponse.redirect(successUrl);
  response.cookies.set('gcal_oauth_state', '', { maxAge: 0, path: '/' });
  return response;
}
