'use client';

import { useState } from 'react';
import { supabase } from '@/lib/supabase';
import { Plus, X, OrbitLogo } from '@/components/icons';

export default function WorkspaceSetup({ user, onDone, onCancel, isModal = false }) {
  const [step, setStep]           = useState('choice'); // choice | create | join
  const [wsName, setWsName]       = useState('');
  const [teams, setTeams]         = useState([]);
  const [teamInput, setTeamInput] = useState('');
  const [joinCode, setJoinCode]   = useState('');
  const [role, setRole]           = useState('');
  const [loading, setLoading]     = useState(false);
  const [err, setErr]             = useState('');
  const [created, setCreated]     = useState(null);

  const addTeam = () => {
    const t = teamInput.trim();
    if (t && !teams.includes(t)) setTeams((ts) => [...ts, t]);
    setTeamInput('');
  };

  const createWorkspace = async () => {
    if (!wsName.trim()) { setErr('Enter a workspace name.'); return; }
    if (teams.length === 0) { setErr('Add at least one team.'); return; }
    setErr(''); setLoading(true);
    const code = Math.random().toString(36).slice(2, 10).toUpperCase();
    const { data: ws, error: wsErr } = await supabase
      .from('workspaces')
      .insert({ name: wsName.trim(), join_code: code, created_by: user.id })
      .select()
      .single();
    if (wsErr) { setErr(wsErr.message); setLoading(false); return; }

    for (const tname of teams) {
      await supabase.from('teams').insert({ workspace_id: ws.id, name: tname });
    }
    await supabase.from('members').insert({
      user_id:      user.id,
      workspace_id: ws.id,
      team_id:      null,
      role:         'Founder',
      is_founder:   true,
      full_name:    user.user_metadata?.full_name || user.email,
    });

    // Auto-create #general channel for the new workspace
    await supabase.from('chat_channels').insert({
      workspace_id: ws.id,
      name:         'general',
      type:         'public',
      description:  'General workspace discussion',
      created_by:   user.id,
    });

    setCreated({ workspace: ws, join_code: code });
    setLoading(false);
  };

  const joinWorkspace = async () => {
    if (!joinCode.trim()) { setErr('Enter a join code.'); return; }
    if (!role.trim()) { setErr('Enter your role.'); return; }
    setErr(''); setLoading(true);

    const { data: ws, error: wsErr } = await supabase
      .from('workspaces')
      .select('*')
      .eq('join_code', joinCode.trim().toUpperCase())
      .maybeSingle();
    if (wsErr || !ws) { setErr('Invalid join code. Check with your founder.'); setLoading(false); return; }

    // Idempotency — don't re-join
    const { data: existing } = await supabase
      .from('members')
      .select('id')
      .eq('user_id', user.id)
      .eq('workspace_id', ws.id)
      .maybeSingle();
    if (existing) { setErr('You are already a member of this workspace.'); setLoading(false); return; }

    const { error: mErr } = await supabase.from('members').insert({
      user_id:      user.id,
      workspace_id: ws.id,
      team_id:      null, // Founder will assign teams
      role:         role.trim(),
      is_founder:   false,
      full_name:    user.user_metadata?.full_name || user.email,
    });
    if (mErr) { setErr(mErr.message); setLoading(false); return; }
    setLoading(false);
    onDone();
  };

  const cardContent = () => {
    if (created) return (
      <>
        <div className="setup-step">Setup complete 🎉</div>
        <div className="setup-title">Workspace created!</div>
        <div className="setup-sub">Share this code with your team so they can join.</div>
        <div className="code-display" style={{ marginBottom: 20 }}>
          <div className="code">{created.join_code}</div>
          <div className="code-label">Join code · share this with your team</div>
        </div>
        <button className="btn btn-primary btn-full" onClick={onDone}>Enter Workspace →</button>
      </>
    );

    if (step === 'choice') return (
      <>
        <div className="auth-logo">
          <div className="auth-logo-mark"><OrbitLogo size={18} /></div>
          <span className="auth-logo-text">Bordly</span>
        </div>
        <div className="setup-title">
          {isModal ? 'Add a workspace' : `Welcome, ${user.user_metadata?.full_name?.split(' ')[0] || 'there'}!`}
        </div>
        <div className="setup-sub">
          {isModal
            ? 'Create a new workspace or join an existing one.'
            : 'Are you starting a new workspace or joining an existing team?'}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <button className="btn btn-primary btn-full" style={{ padding: 14 }} onClick={() => setStep('create')}>
            🚀 Create a new workspace
          </button>
          <button className="btn btn-ghost btn-full" style={{ padding: 14 }} onClick={() => setStep('join')}>
            🔗 Join with a code
          </button>
        </div>
        {isModal && onCancel && (
          <button className="btn btn-ghost btn-full" style={{ marginTop: 8 }} onClick={onCancel}>
            Cancel
          </button>
        )}
      </>
    );

    if (step === 'create') return (
      <>
        <div className="setup-step">Founder setup</div>
        <div className="setup-title">Create your workspace</div>
        <div className="setup-sub">Name your company and add the teams you work with.</div>
        <div className="field">
          <div className="flabel">Workspace / Company Name</div>
          <input className="finput" placeholder="e.g. Acme Studio" value={wsName}
            onChange={(e) => setWsName(e.target.value)} />
        </div>
        <div className="field">
          <div className="flabel">Teams (press Enter to add)</div>
          <div style={{ display: 'flex', gap: 8 }}>
            <input className="finput" placeholder="e.g. Design Team"
              value={teamInput} onChange={(e) => setTeamInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && addTeam()} style={{ flex: 1 }} />
            <button className="btn btn-ghost" onClick={addTeam}><Plus /></button>
          </div>
          <div className="chip-row" style={{ marginTop: 8 }}>
            {teams.map((t) => (
              <div key={t} className="team-chip">
                {t}
                <button onClick={() => setTeams((ts) => ts.filter((x) => x !== t))}>×</button>
              </div>
            ))}
            {teams.length === 0 && <span style={{ fontSize: 12, color: 'var(--text3)' }}>No teams yet</span>}
          </div>
        </div>
        {err && <div className="err-msg">{err}</div>}
        <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
          <button className="btn btn-ghost" onClick={() => setStep('choice')}>Back</button>
          <button className="btn btn-primary" style={{ flex: 1, justifyContent: 'center' }}
            onClick={createWorkspace} disabled={loading}>
            {loading ? 'Creating…' : 'Create Workspace →'}
          </button>
        </div>
      </>
    );

    // step === 'join'
    return (
      <>
        <div className="setup-step">Joining a workspace</div>
        <div className="setup-title">Enter your join code</div>
        <div className="setup-sub">Your founder should have shared an 8-character code with you.</div>
        <div className="field">
          <div className="flabel">Join Code</div>
          <input className="finput" placeholder="e.g. AB3XY7KP" value={joinCode}
            onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
            style={{ fontFamily: 'var(--mono)', letterSpacing: '.1em', fontSize: 16 }} />
        </div>
        <div className="field">
          <div className="flabel">Your Role</div>
          <input className="finput" placeholder="e.g. Designer, Developer, Editor…"
            value={role} onChange={(e) => setRole(e.target.value)} />
        </div>
        {err && <div className="err-msg">{err}</div>}
        <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
          <button className="btn btn-ghost" onClick={() => setStep('choice')}>Back</button>
          <button className="btn btn-primary" style={{ flex: 1, justifyContent: 'center' }}
            onClick={joinWorkspace} disabled={loading}>
            {loading ? 'Joining…' : 'Join Workspace →'}
          </button>
        </div>
      </>
    );
  };

  if (isModal) {
    return (
      <div className="overlay" onClick={(e) => e.target === e.currentTarget && onCancel?.()}>
        <div className="setup-card" style={{ animation: 'slideUp .17s ease', boxShadow: 'var(--sh-lg)' }}>
          {cardContent()}
        </div>
      </div>
    );
  }

  return (
    <div className="setup-wrap">
      <div className="setup-card">{cardContent()}</div>
    </div>
  );
}
