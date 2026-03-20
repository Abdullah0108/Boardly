'use client';

import { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { teamColor } from '@/lib/constants';
import Avatar from '@/components/Avatar';
import { X, Plus, Copy, Link, Trash, UserPlus, IconKey, IconLinkAlt } from '@/components/icons';

export default function ManageModal({
  workspace,
  teams,
  members,
  teamMemberLinks,
  member: currentMember,
  user,
  onClose,
  onTeamCreated,
  onTeamDeleted,
  onTeamMembershipsChanged,
}) {
  const [activeTab, setActiveTab]     = useState('members');
  const [newTeam, setNewTeam]         = useState('');
  const [adding, setAdding]           = useState(false);
  const [copied, setCopied]           = useState(null); // which thing was copied
  const [inviteLinks, setInviteLinks] = useState([]);
  const [generatingLink, setGeneratingLink] = useState(false);
  const [expandedMember, setExpandedMember] = useState(null);
  const [savingAssign, setSavingAssign]     = useState(null);
  const [assignToast, setAssignToast]       = useState(null);

  // Local optimistic copy — updates instantly so checkboxes are always correct
  const [localTmLinks, setLocalTmLinks] = useState(teamMemberLinks);
  useEffect(() => { setLocalTmLinks(teamMemberLinks); }, [teamMemberLinks]);

  useEffect(() => {
    supabase
      .from('invite_links')
      .select('*')
      .eq('workspace_id', workspace.id)
      .eq('is_revoked', false)
      .order('created_at', { ascending: false })
      .then(({ data }) => setInviteLinks(data ?? []));
  }, [workspace.id]);

  const showToast = (msg, err = false) => {
    setAssignToast({ msg, err });
    setTimeout(() => setAssignToast(null), 2800);
  };

  const copyText = (text, key) => {
    navigator.clipboard.writeText(text);
    setCopied(key);
    setTimeout(() => setCopied(null), 2000);
  };

  const createTeam = async () => {
    if (!newTeam.trim()) return;
    setAdding(true);
    const { data, error } = await supabase
      .from('teams')
      .insert({ workspace_id: workspace.id, name: newTeam.trim() })
      .select()
      .single();
    if (!error) { onTeamCreated(data); setNewTeam(''); }
    setAdding(false);
  };

  const generateInviteLink = async () => {
    setGeneratingLink(true);
    const { data, error } = await supabase
      .from('invite_links')
      .insert({ workspace_id: workspace.id, created_by: user.id })
      .select()
      .single();
    if (!error && data) {
      const url = `${window.location.origin}/invite/${data.token}`;
      navigator.clipboard.writeText(url);
      setInviteLinks((prev) => [data, ...prev]);
      setCopied('newlink');
      setTimeout(() => setCopied(null), 2000);
    }
    setGeneratingLink(false);
  };

  const revokeLink = async (id) => {
    await supabase.from('invite_links').update({ is_revoked: true }).eq('id', id);
    setInviteLinks((prev) => prev.filter((l) => l.id !== id));
  };

  const deleteTeam = async (teamId) => {
    if (!confirm('Delete this team? All members will be unassigned.')) return;
    const { error } = await supabase.from('teams').delete().eq('id', teamId);
    if (error) { showToast(`Failed to delete team: ${error.message}`, true); return; }
    setLocalTmLinks((prev) => prev.filter((tm) => tm.team_id !== teamId));
    showToast('Team deleted');
    onTeamMembershipsChanged();
    onTeamDeleted?.(teamId);
  };

  const fmtDate = (d) => new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

  /* ── Team assignment — uses localTmLinks for instant optimistic UI ── */
  const isInTeam = (userId, teamId) =>
    localTmLinks.some((tm) => tm.user_id === userId && tm.team_id === teamId);

  const toggleTeamMembership = async (mem, teamId) => {
    const currentlyIn = isInTeam(mem.user_id, teamId);
    const key = `${mem.user_id}:${teamId}`;
    const teamName = teams.find((t) => t.id === teamId)?.name ?? 'team';

    // Optimistic update — checkbox flips immediately
    if (currentlyIn) {
      setLocalTmLinks((prev) => prev.filter((tm) => !(tm.user_id === mem.user_id && tm.team_id === teamId)));
    } else {
      setLocalTmLinks((prev) => [...prev, { user_id: mem.user_id, team_id: teamId, workspace_id: workspace.id, id: `temp-${key}` }]);
    }

    setSavingAssign(key);

    let error;
    if (currentlyIn) {
      ({ error } = await supabase.from('team_members').delete()
        .eq('user_id', mem.user_id).eq('team_id', teamId));
    } else {
      ({ error } = await supabase.from('team_members').insert({
        user_id: mem.user_id, team_id: teamId, workspace_id: workspace.id,
      }));
    }

    if (error) {
      // Revert optimistic update
      setLocalTmLinks(teamMemberLinks);
      showToast(`Failed to update team: ${error.message}`, true);
    } else {
      showToast(currentlyIn ? `Removed from ${teamName}` : `Added to ${teamName}`);
      onTeamMembershipsChanged();
    }
    setSavingAssign(null);
  };

  const getMemberTeams = (mem) => {
    const ids = localTmLinks.filter((tm) => tm.user_id === mem.user_id).map((tm) => tm.team_id);
    return teams.filter((t) => ids.includes(t.id));
  };

  return (
    <div className="overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="manage-modal">
        <div className="modal-hd">
          <div className="modal-hd-left">
            <div style={{ fontSize: 10, fontFamily: 'var(--mono)', color: 'var(--text3)', marginBottom: 4 }}>WORKSPACE</div>
            <div style={{ fontSize: 17, fontWeight: 700 }}>{workspace.name}</div>
          </div>
          <button className="ibtn" onClick={onClose}><X /></button>
        </div>

        {/* Tabs */}
        <div style={{ display: 'flex', borderBottom: '1px solid var(--border)', padding: '0 20px' }}>
          {[
            { id: 'members', label: 'Members' },
            { id: 'invite',  label: 'Invite' },
            { id: 'teams',   label: 'Teams' },
          ].map((tab) => (
            <button key={tab.id} onClick={() => setActiveTab(tab.id)} style={{
              padding: '10px 14px', border: 'none', background: 'none',
              fontFamily: 'var(--sans)', fontSize: 13, fontWeight: 500, cursor: 'pointer',
              color: activeTab === tab.id ? 'var(--text)' : 'var(--text2)',
              borderBottom: activeTab === tab.id ? '2px solid var(--accent)' : '2px solid transparent',
              marginBottom: -1, transition: 'all .12s',
            }}>
              {tab.label}
            </button>
          ))}
        </div>

        <div className="modal-body">

          {/* ── Members Tab ── */}
          {activeTab === 'members' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {members.map((m) => {
                const memberTeams = getMemberTeams(m);
                const isExpanded  = expandedMember === m.id;
                return (
                  <div key={m.id} className="member-row" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <Avatar name={m.full_name} color="#3b82f6" size={32} />
                      <div className="member-info">
                        <div className="member-name">{m.full_name}</div>
                        <div className="member-role">
                          {m.role}
                          {memberTeams.length > 0 && (
                            <span> · {memberTeams.map((t) => t.name).join(', ')}</span>
                          )}
                          {memberTeams.length === 0 && !m.is_founder && (
                            <span style={{ color: 'var(--yellow)' }}> · No team assigned</span>
                          )}
                        </div>
                      </div>
                      {m.is_founder && <span className="badge badge-founder">Founder</span>}
                      {currentMember?.is_founder && !m.is_founder && (
                        <button
                          className="ibtn"
                          title="Assign teams"
                          onClick={() => setExpandedMember(isExpanded ? null : m.id)}
                          style={{ marginLeft: 'auto' }}
                        >
                          <UserPlus />
                        </button>
                      )}
                    </div>

                    {/* Team assignment chips */}
                    {isExpanded && currentMember?.is_founder && (
                      <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--border)' }}>
                        <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase', color: 'var(--text3)', marginBottom: 8 }}>
                          Assign to Teams
                        </div>
                        {teams.length === 0 && (
                          <div style={{ fontSize: 12, color: 'var(--text3)' }}>No teams yet — create one in the Teams tab.</div>
                        )}
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                          {teams.map((t, i) => {
                            const inTeam   = isInTeam(m.user_id, t.id);
                            const thisKey  = `${m.user_id}:${t.id}`;
                            const isSaving = savingAssign === thisKey;
                            const color    = teamColor(i);
                            return (
                              <button
                                key={t.id}
                                className={`team-assign-chip${inTeam ? ' in-team' : ''}`}
                                onClick={() => !isSaving && toggleTeamMembership(m, t.id)}
                                disabled={isSaving}
                                type="button"
                              >
                                <div className="team-dot" style={{ background: color }} />
                                <span style={{ flex: 1 }}>{t.name}</span>
                                {isSaving ? (
                                  <span className="team-assign-saving">…</span>
                                ) : (
                                  <span className={`team-assign-badge${inTeam ? ' in' : ''}`}>
                                    {inTeam ? '✓' : '+'}
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* ── Invite Tab — 2 clear options ── */}
          {activeTab === 'invite' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>

              {/* Option 1: Join Code */}
              <div className="invite-option-card">
                <div className="invite-option-icon"><IconKey size={16} /></div>
                <div style={{ flex: 1 }}>
                  <div className="invite-option-title">Join Code</div>
                  <div className="invite-option-desc">Share this 8-character code. Anyone with it can join your workspace.</div>
                  <div className="invite-code-display">
                    <span className="invite-code-text">{workspace.join_code}</span>
                    <button
                      className={`btn btn-ghost invite-copy-btn${copied === 'code' ? ' copied' : ''}`}
                      onClick={() => copyText(workspace.join_code, 'code')}
                    >
                      <Copy />
                      {copied === 'code' ? 'Copied!' : 'Copy Code'}
                    </button>
                  </div>
                </div>
              </div>

              {/* Option 2: Invite Link */}
              <div className="invite-option-card">
                <div className="invite-option-icon"><IconLinkAlt size={16} /></div>
                <div style={{ flex: 1 }}>
                  <div className="invite-option-title">Invite Link</div>
                  <div className="invite-option-desc">Generate a one-click link. Recipients land on a join page — no code needed.</div>
                  <button
                    className="btn btn-primary"
                    style={{ marginTop: 10, width: '100%', justifyContent: 'center' }}
                    onClick={generateInviteLink}
                    disabled={generatingLink}
                  >
                    <Link />
                    {generatingLink ? 'Generating…' : copied === 'newlink' ? 'Copied to clipboard!' : 'Generate & Copy Link'}
                  </button>

                  {/* Active links list */}
                  {inviteLinks.length > 0 && (
                    <div style={{ marginTop: 12 }}>
                      <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '.07em', textTransform: 'uppercase', color: 'var(--text3)', marginBottom: 6 }}>
                        Active Links
                      </div>
                      {inviteLinks.map((lnk) => (
                        <div key={lnk.id} className="invite-link-row" style={{ marginBottom: 6 }}>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div className="invite-link-url">
                              {window.location.origin}/invite/{lnk.token}
                            </div>
                            <div className="invite-link-meta">
                              Created {fmtDate(lnk.created_at)} · {lnk.use_count} use{lnk.use_count !== 1 ? 's' : ''}
                              {lnk.max_uses ? ` / ${lnk.max_uses}` : ' (unlimited)'}
                            </div>
                          </div>
                          <button className="ibtn" title="Copy link"
                            onClick={() => copyText(`${window.location.origin}/invite/${lnk.token}`, lnk.id)}>
                            <Copy />
                          </button>
                          <button className="ibtn" title="Revoke" style={{ color: 'var(--red)' }} onClick={() => revokeLink(lnk.id)}>
                            <Trash />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

            </div>
          )}

          {/* ── Teams Tab ── */}
          {activeTab === 'teams' && (
            <div>
              <div className="thread-hd">Teams ({teams.length})</div>
              <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
                <input
                  className="finput"
                  placeholder="New team name…"
                  value={newTeam}
                  onChange={(e) => setNewTeam(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && createTeam()}
                  style={{ flex: 1 }}
                />
                <button className="btn btn-primary" onClick={createTeam} disabled={adding}><Plus /></button>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                {teams.map((t, i) => {
                  const count = localTmLinks.filter((tm) => tm.team_id === t.id).length;
                  return (
                    <div key={t.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 12px', background: 'var(--surface2)', borderRadius: 8, border: '1px solid var(--border)' }}>
                      <div className="team-dot" style={{ background: teamColor(i), width: 10, height: 10 }} />
                      <span style={{ fontSize: 13, fontWeight: 600, flex: 1 }}>{t.name}</span>
                      <span style={{ fontSize: 11, fontFamily: 'var(--mono)', color: 'var(--text3)' }}>
                        {count} member{count !== 1 ? 's' : ''}
                      </span>
                      <button
                        className="ibtn"
                        style={{ color: 'var(--red)', opacity: .7 }}
                        title="Delete team"
                        onClick={() => deleteTeam(t.id)}
                      >
                        <Trash />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

        </div>

        {/* Assignment toast */}
        {assignToast && (
          <div style={{
            position: 'absolute', bottom: 16, left: '50%', transform: 'translateX(-50%)',
            background: assignToast.err ? 'var(--red)' : '#1a7a42',
            color: '#fff', padding: '8px 16px', borderRadius: 8,
            fontSize: 13, fontWeight: 500, whiteSpace: 'nowrap',
            boxShadow: 'var(--sh-md)', zIndex: 10,
          }}>
            {assignToast.msg}
          </div>
        )}
      </div>
    </div>
  );
}
