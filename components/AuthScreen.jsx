'use client';

import { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { OrbitLogo, IconLinkAlt } from '@/components/icons';

export default function AuthScreen({ onAuth }) {
  const [tab, setTab]         = useState('signin');
  const [email, setEmail]     = useState('');
  const [pass, setPass]       = useState('');
  const [name, setName]       = useState('');
  const [loading, setLoading] = useState(false);
  const [err, setErr]         = useState('');
  const [pendingInviteWs, setPendingInviteWs] = useState(null); // workspace name from invite

  // Check if there's a pending invite token in sessionStorage (set by /invite/[token] page)
  useEffect(() => {
    const token = sessionStorage.getItem('pending_invite_token');
    if (token) {
      // Fetch workspace name to show the banner
      supabase
        .from('invite_links')
        .select('workspace_id, workspaces(name)')
        .eq('token', token)
        .eq('is_revoked', false)
        .maybeSingle()
        .then(({ data }) => {
          if (data?.workspaces?.name) setPendingInviteWs(data.workspaces.name);
        });
    }
  }, []);

  const signInWithGoogle = async () => {
    setErr('');
    setLoading(true);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        scopes: 'https://www.googleapis.com/auth/calendar',
        queryParams: { access_type: 'offline', prompt: 'consent' },
        redirectTo: `${window.location.origin}/app?gcal=connected`,
      },
    });
    if (error) { setErr(error.message); setLoading(false); }
    // On success: browser redirects to Google — no further action here
  };

  const submit = async () => {
    setErr('');
    setLoading(true);

    // Pull pending token right before using it (then clear it)
    const pendingToken = sessionStorage.getItem('pending_invite_token');

    if (tab === 'signin') {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password: pass });
      if (error) { setErr(error.message); setLoading(false); return; }
      if (pendingToken) sessionStorage.removeItem('pending_invite_token');
      onAuth(data.user, pendingToken || null);
    } else {
      if (!name.trim()) { setErr('Please enter your full name.'); setLoading(false); return; }
      const { data, error } = await supabase.auth.signUp({
        email,
        password: pass,
        options: { data: { full_name: name } },
      });
      if (error) { setErr(error.message); setLoading(false); return; }
      if (data.user) {
        if (pendingToken) sessionStorage.removeItem('pending_invite_token');
        onAuth(data.user, pendingToken || null);
      } else {
        setErr('Check your email to confirm your account, then sign in.');
      }
    }
    setLoading(false);
  };

  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <div className="auth-logo">
          <div className="auth-logo-mark"><OrbitLogo size={18} /></div>
          <span className="auth-logo-text">Bordly</span>
        </div>

        {pendingInviteWs && (
          <div className="auth-invite-banner">
            <IconLinkAlt size={13} /> You've been invited to join <strong>{pendingInviteWs}</strong>
          </div>
        )}

        <div className="auth-title">{tab === 'signin' ? 'Welcome back' : 'Create your account'}</div>
        <div className="auth-sub">
          {tab === 'signin' ? 'Sign in to your workspace.' : 'Get started with your team board.'}
        </div>

        <div className="auth-tabs">
          <button className={`auth-tab${tab === 'signin' ? ' on' : ''}`} onClick={() => setTab('signin')}>Sign In</button>
          <button className={`auth-tab${tab === 'signup' ? ' on' : ''}`} onClick={() => setTab('signup')}>Sign Up</button>
        </div>

        {tab === 'signup' && (
          <div className="field">
            <div className="flabel">Full Name</div>
            <input className="finput" placeholder="Your full name" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
        )}

        <div className="field">
          <div className="flabel">Email</div>
          <input
            className="finput"
            type="email"
            placeholder="you@company.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && submit()}
          />
        </div>

        <div className="field">
          <div className="flabel">Password</div>
          <input
            className="finput"
            type="password"
            placeholder="••••••••"
            value={pass}
            onChange={(e) => setPass(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && submit()}
          />
        </div>

        {err && <div className="err-msg">{err}</div>}

        <button className="btn btn-primary btn-full" style={{ marginTop: 8 }} onClick={submit} disabled={loading}>
          {loading ? 'Please wait…' : tab === 'signin' ? 'Sign In' : 'Create Account'}
        </button>

        <div className="auth-divider"><span>or</span></div>

        <button className="btn-google" onClick={signInWithGoogle} disabled={loading}>
          <svg width="18" height="18" viewBox="0 0 18 18" xmlns="http://www.w3.org/2000/svg">
            <path d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844c-.209 1.125-.843 2.078-1.796 2.717v2.258h2.908c1.702-1.567 2.684-3.875 2.684-6.615z" fill="#4285F4"/>
            <path d="M9 18c2.43 0 4.467-.806 5.956-2.184l-2.908-2.258c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 0 0 9 18z" fill="#34A853"/>
            <path d="M3.964 10.707A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.707V4.961H.957A8.996 8.996 0 0 0 0 9c0 1.452.348 2.827.957 4.039l3.007-2.332z" fill="#FBBC05"/>
            <path d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.961L3.964 7.293C4.672 5.163 6.656 3.58 9 3.58z" fill="#EA4335"/>
          </svg>
          Continue with Google
        </button>
      </div>
    </div>
  );
}
