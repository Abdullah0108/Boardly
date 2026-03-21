'use client';

import { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { teamColor } from '@/lib/constants';
import Avatar from '@/components/Avatar';
import { X, Plus, Copy, Trash, UserPlus, IconKey, IconLinkAlt, Link } from '@/components/icons';
import ConfirmModal from '@/components/ConfirmModal';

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
  onWorkspaceDeleted,
  onMemberUpdated,
}) {
  const [activeTab, setActiveTab]     = useState('members');
  const [newTeam, setNewTeam]         = useState('');
  const [adding, setAdding]           = useState(false);
  const [copied, setCopied]           = useState(null);
  const [generatingLink, setGeneratingLink] = useState(false);
  const [maxUses, setMaxUses]               = useState('');   // '' = unlimited
  const [expandedMember, setExpandedMember] = useState(null);
  const [savingAssign, setSavingAssign]     = useState(null);
  const [assignToast, setAssignToast]       = useState(null);
  const [deletingWs, setDeletingWs]         = useState(false);
  const [savingRole, setSavingRole]         = useState(null); // user_id being saved

  // Local optimistic copies — update instantly without waiting for realtime
  const [localTmLinks,  setLocalTmLinks]  = useState(teamMemberLinks);
  const [localMembers,  setLocalMembers]  = useState(members);
  const [confirmState, setConfirmState] = useState(null); // { title, message, onConfirm }
  useEffect(() => { setLocalTmLinks(teamMemberLinks); }, [teamMemberLinks]);
  useEffect(() => { setLocalMembers(members); }, [members]);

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
    const parsed = parseInt(maxUses, 10);
    const { data, error } = await supabase
      .from('invite_links')
      .insert({
        workspace_id: workspace.id,
        created_by:   user.id,
        max_uses:     parsed > 0 ? parsed : null,
      })
      .select()
      .single();
    if (!error && data) {
      const url = `${window.location.origin}/invite/${data.token}`;
      navigator.clipboard.writeText(url);
      setCopied('newlink');
      setTimeout(() => setCopied(null), 2500);
    }
    setGeneratingLink(false);
  };

  const deleteTeam = (teamId) => {
    setConfirmState({
      title: 'Delete team?',
      message: 'All members will be unassigned. This cannot be undone.',
      confirmLabel: 'Delete Team',
      onConfirm: async () => {
        const { error } = await supabase.from('teams').delete().eq('id', teamId);
        if (error) { showToast(`Failed to delete team: ${error.message}`, true); return; }
        setLocalTmLinks((prev) => prev.filter((tm) => tm.team_id !== teamId));
        showToast('Team deleted');
        onTeamMembershipsChanged();
        onTeamDeleted?.(teamId);
      },
    });
  };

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

  const deleteWorkspace = () => {
    setConfirmState({
      title: `Delete "${workspace.name}"?`,
      message: 'All teams, tickets, tasks and journal entries will be permanently lost. This cannot be undone.',
      confirmLabel: 'Delete Workspace',
      onConfirm: async () => {
        setDeletingWs(true);
        await supabase.from('workspaces').delete().eq('id', workspace.id);
        setDeletingWs(false);
        onWorkspaceDeleted?.(workspace.id);
        onClose();
      },
    });
  };

  const updatePermissionLevel = async (mem, level) => {
    setSavingRole(mem.user_id);
    // Optimistic update — badge changes instantly
    setLocalMembers(prev => prev.map(m => m.id === mem.id ? { ...m, permission_level: level } : m));
    const { error } = await supabase
      .from('members')
      .update({ permission_level: level })
      .eq('id', mem.id);
    if (error) {
      // Revert on failure
      setLocalMembers(prev => prev.map(m => m.id === mem.id ? { ...m, permission_level: mem.permission_level } : m));
      showToast(`Failed: ${error.message}`, true);
    } else {
      showToast(`${mem.full_name} is now a ${level.charAt(0).toUpperCase() + level.slice(1)}`);
      // Propagate to parent so allMembers stays in sync across modal close/reopen
      onMemberUpdated?.({ ...mem, permission_level: level });
    }
    setSavingRole(null);
  };

  const PERMISSION_LEVELS = [
    { value: 'manager',  label: 'Manager',  desc: 'Can manage teams, view all time, approve billing' },
    { value: 'employee', label: 'Employee', desc: 'Standard access — log time, manage own tickets' },
    { value: 'viewer',   label: 'Viewer',   desc: 'Read-only — can view board but not edit' },
  ];

  const getMemberTeams = (mem) => {
    const ids = localTmLinks.filter((tm) => tm.user_id === mem.user_id).map((tm) => tm.team_id);
    return teams.filter((t) => ids.includes(t.id));
  };

  return (
    <>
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
              {localMembers.map((m) => {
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
                      {m.is_founder
                        ? <span className="badge badge-founder">Owner</span>
                        : <span className={`badge badge-role badge-role-${m.permission_level || 'employee'}`}>
                            {(m.permission_level || 'employee').charAt(0).toUpperCase() + (m.permission_level || 'employee').slice(1)}
                          </span>
                      }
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
                        {/* Permission Level */}
                        <div style={{ marginBottom: 14 }}>
                          <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase', color: 'var(--text3)', marginBottom: 8 }}>
                            Permission Level
                          </div>
                          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                            {PERMISSION_LEVELS.map(({ value, label, desc }) => {
                              const current = m.permission_level || 'employee';
                              const isActive = current === value;
                              return (
                                <button
                                  key={value}
                                  title={desc}
                                  disabled={savingRole === m.user_id}
                                  onClick={() => !isActive && updatePermissionLevel(m, value)}
                                  className={`role-chip${isActive ? ' active' : ''}`}
                                >
                                  {label}
                                </button>
                              );
                            })}
                          </div>
                          <div style={{ fontSize: 10, color: 'var(--text3)', marginTop: 5 }}>
                            {PERMISSION_LEVELS.find(p => p.value === (m.permission_level || 'employee'))?.desc}
                          </div>
                        </div>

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

                  {/* Max uses */}
                  <div className="max-uses-block">
                    <div className="max-uses-header">
                      <span className="max-uses-label">Link uses</span>
                      <span className="max-uses-hint">
                        {maxUses === '' ? 'Unlimited — anyone with this link can join' : `Up to ${maxUses} person${maxUses === '1' ? '' : 's'} can use this link`}
                      </span>
                    </div>
                    <div className="max-uses-seg">
                      {['1', '5', '10', '25', '∞'].map((v) => {
                        const val = v === '∞' ? '' : v;
                        const isActive = maxUses === val;
                        return (
                          <button key={v} className={`max-uses-pill${isActive ? ' active' : ''}`} onClick={() => setMaxUses(val)}>
                            {v}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <button
                    onClick={generateInviteLink}
                    disabled={generatingLink}
                    style={{
                      display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7,
                      width: '100%', marginTop: 10, padding: '9px 16px',
                      fontSize: 13, fontWeight: 600, fontFamily: 'var(--sans)',
                      border: `1.5px solid ${copied === 'newlink' ? '#1a7a42' : 'var(--border2)'}`,
                      borderRadius: 9, cursor: generatingLink ? 'not-allowed' : 'pointer',
                      background: copied === 'newlink' ? 'rgba(26,122,66,.07)' : 'var(--surface)',
                      color: copied === 'newlink' ? '#1a7a42' : 'var(--text2)',
                      opacity: generatingLink ? .55 : 1,
                      transition: 'all .13s',
                    }}
                  >
                    <Link />
                    {generatingLink ? 'Generating…' : copied === 'newlink' ? 'Copied to clipboard!' : 'Generate & Copy Link'}
                  </button>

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

          {/* ── Danger Zone (founders only) ── */}
          {currentMember?.is_founder && (
            <div style={{ marginTop: 24, padding: '16px', background: 'rgba(192,57,43,.05)', border: '1px solid rgba(192,57,43,.2)', borderRadius: 10 }}>
              <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.07em', textTransform: 'uppercase', color: '#c0392b', marginBottom: 8 }}>Danger Zone</div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                <div>
                  <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text)', marginBottom: 2 }}>Delete this workspace</div>
                  <div style={{ fontSize: 12, color: 'var(--text3)' }}>Permanently removes all teams, tickets, tasks and journal entries.</div>
                </div>
                <button
                  className="btn"
                  style={{ flexShrink: 0, background: '#c0392b', color: '#fff', border: 'none', padding: '6px 14px', fontSize: 12, fontWeight: 600 }}
                  onClick={deleteWorkspace}
                  disabled={deletingWs}
                >
                  {deletingWs ? 'Deleting…' : 'Delete Workspace'}
                </button>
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
    {confirmState && (
      <ConfirmModal
        title={confirmState.title}
        message={confirmState.message}
        confirmLabel={confirmState.confirmLabel}
        danger
        onConfirm={confirmState.onConfirm}
        onCancel={() => setConfirmState(null)}
      />
    )}
    </>
  );
}
