'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { IconWorkspace, IconXCircle, IconClock } from '@/components/icons';
import { OrbitLogo, Shield } from '@/components/icons';

export default function InvitePage() {
  const { token } = useParams();
  const router    = useRouter();

  const [status, setStatus]     = useState('loading'); // loading | valid | invalid | expired | joining
  const [inviteData, setInviteData] = useState(null);
  const [err, setErr]           = useState('');

  useEffect(() => {
    if (!token) { setStatus('invalid'); return; }

    supabase
      .from('invite_links')
      .select('*, workspaces(name, settings)')
      .eq('token', token)
      .eq('is_revoked', false)
      .maybeSingle()
      .then(({ data, error }) => {
        if (error || !data) { setStatus('invalid'); return; }
        if (data.expires_at && new Date(data.expires_at) < new Date()) { setStatus('expired'); return; }
        if (data.max_uses !== null && data.use_count >= data.max_uses) { setStatus('expired'); return; }
        setInviteData(data);
        setStatus('valid');
      });
  }, [token]);

  const handleAccept = async () => {
    setStatus('joining');
    const { data: { session } } = await supabase.auth.getSession();

    if (!session) {
      // Not logged in — store token and redirect to auth
      sessionStorage.setItem('pending_invite_token', token);
      router.push('/app');
      return;
    }

    // Already authenticated — join immediately
    const u = session.user;

    // Validate invite again (freshness check)
    const { data: inv } = await supabase
      .from('invite_links')
      .select('*')
      .eq('token', token)
      .eq('is_revoked', false)
      .maybeSingle();

    if (!inv) { setErr('This invite link is no longer valid.'); setStatus('valid'); return; }
    if (inv.expires_at && new Date(inv.expires_at) < new Date()) {
      setErr('This invite link has expired.'); setStatus('valid'); return;
    }
    if (inv.max_uses !== null && inv.use_count >= inv.max_uses) {
      setErr('This invite link has reached its maximum uses.'); setStatus('valid'); return;
    }

    // Idempotency check
    const { data: existing } = await supabase
      .from('members')
      .select('id')
      .eq('user_id', u.id)
      .eq('workspace_id', inv.workspace_id)
      .maybeSingle();

    if (!existing) {
      const { error: mErr } = await supabase.from('members').insert({
        user_id:      u.id,
        workspace_id: inv.workspace_id,
        role:         'Member',
        is_founder:   false,
        full_name:    u.user_metadata?.full_name || u.email,
        team_id:      null,
      });
      if (mErr) { setErr(mErr.message); setStatus('valid'); return; }
    }

    // Increment use count
    supabase.from('invite_links')
      .update({ use_count: (inv.use_count ?? 0) + 1 })
      .eq('id', inv.id)
      .then(() => {});

    // Switch to new workspace
    if (typeof window !== 'undefined') {
      localStorage.setItem('orbit_active_ws', inv.workspace_id);
    }

    router.push('/app');
  };

  const wsName = inviteData?.workspaces?.name ?? 'a workspace';
  const wsIcon = inviteData?.workspaces?.settings?.icon ?? null;

  /* ── Render states ── */
  if (status === 'loading') return (
    <div className="invite-wrap">
      <div className="invite-card">
        <div className="loading" style={{ height: 160 }}>
          <div className="spinner" /><span>Validating invite…</span>
        </div>
      </div>
    </div>
  );

  if (status === 'invalid') return (
    <div className="invite-wrap">
      <div className="invite-card">
        <div className="invite-ws-icon" style={{ color: 'var(--text3)' }}><IconXCircle size={40} /></div>
        <div className="invite-title">Invalid Invite Link</div>
        <div className="invite-sub">This invite link doesn't exist or has been revoked.</div>
        <button className="btn btn-ghost btn-full" onClick={() => router.push('/')}>Go to Orbit</button>
      </div>
    </div>
  );

  if (status === 'expired') return (
    <div className="invite-wrap">
      <div className="invite-card">
        <div className="invite-ws-icon" style={{ color: 'var(--text3)' }}><IconClock size={40} /></div>
        <div className="invite-title">Link Expired</div>
        <div className="invite-sub">This invite link has expired or reached its maximum uses. Ask a founder for a new one.</div>
        <button className="btn btn-ghost btn-full" onClick={() => router.push('/')}>Go to Orbit</button>
      </div>
    </div>
  );

  return (
    <div className="invite-wrap">
      <div className="invite-card">
        {/* Logo */}
        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 20 }}>
          <div style={{ width: 40, height: 40, background: 'var(--text)', borderRadius: 12, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <OrbitLogo size={20} />
          </div>
        </div>

        <div className="invite-ws-icon" style={{ color: 'var(--text2)' }}>{wsIcon || <IconWorkspace size={40} />}</div>
        <div className="invite-title">You're invited!</div>

        <div className="invite-badge">
          Join <strong style={{ marginLeft: 4 }}>{wsName}</strong>
        </div>

        <div className="invite-sub">
          Accept this invite to join the <strong>{wsName}</strong> workspace on Orbit Board.
          A founder will assign you to your team.
        </div>

        {/* Security note */}
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8, padding: '10px 12px', background: 'var(--surface2)', border: '1px solid var(--border)', borderRadius: 8, marginBottom: 20, textAlign: 'left' }}>
          <Shield />
          <span style={{ fontSize: 12, color: 'var(--text2)', lineHeight: 1.5 }}>
            Only accept invites from people you trust. You will need to create an account or sign in.
          </span>
        </div>

        {err && <div className="err-msg" style={{ marginBottom: 12 }}>{err}</div>}

        <button
          className="btn btn-primary btn-full"
          onClick={handleAccept}
          disabled={status === 'joining'}
          style={{ marginBottom: 8 }}
        >
          {status === 'joining' ? 'Joining…' : '✓ Accept Invite'}
        </button>
        <button className="btn btn-ghost btn-full" onClick={() => router.push('/')}>
          Not now
        </button>
      </div>
    </div>
  );
}
