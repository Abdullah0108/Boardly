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
      </div>
    </div>
  );
}
