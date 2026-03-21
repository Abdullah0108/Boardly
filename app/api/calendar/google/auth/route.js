import { NextResponse } from 'next/server';

/**
 * GET /api/calendar/google/auth?userId=...&workspaceId=...
 *
 * Initiates the Google OAuth 2.0 flow.
 * Redirects the user's browser to Google's consent screen.
 *
 * Required env vars:
 *   GOOGLE_CLIENT_ID       — from Google Cloud Console → Credentials
 *   NEXT_PUBLIC_APP_URL    — your app's base URL (e.g. https://yourapp.com)
 */
export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const userId      = searchParams.get('userId');
  const workspaceId = searchParams.get('workspaceId');

  if (!userId || !workspaceId) {
    return NextResponse.json({ error: 'Missing userId or workspaceId' }, { status: 400 });
  }

  const clientId = process.env.GOOGLE_CLIENT_ID;
  const appUrl   = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';

  if (!clientId) {
    return NextResponse.json(
      { error: 'GOOGLE_CLIENT_ID is not configured. Add it to your .env.local file.' },
      { status: 500 }
    );
  }

  // Encode user context into state (base64url). This is verified in the callback.
  // Not a security secret — just routing info. CSRF is mitigated by the httpOnly cookie below.
  const statePayload = Buffer.from(
    JSON.stringify({ userId, workspaceId, ts: Date.now() })
  ).toString('base64url');

  const redirectUri = `${appUrl}/api/calendar/google/callback`;

  const oauthParams = new URLSearchParams({
    client_id:     clientId,
    redirect_uri:  redirectUri,
    response_type: 'code',
    scope: [
      'https://www.googleapis.com/auth/calendar',
      'https://www.googleapis.com/auth/userinfo.email',
    ].join(' '),
    access_type:   'offline',
    prompt:        'consent',   // force refresh_token to be returned
    state:         statePayload,
  });

  const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?${oauthParams}`;

  const response = NextResponse.redirect(authUrl);

  // Store state in httpOnly cookie so callback can verify it
  response.cookies.set('gcal_oauth_state', statePayload, {
    httpOnly: true,
    secure:   process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge:   600, // 10 minutes
    path:     '/',
  });

  return response;
}
