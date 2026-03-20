'use client';

import { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { X, IconDM } from '@/components/icons';
import Avatar from '@/components/Avatar';

export default function ChannelMembersModal({
  channel,
  workspaceId,
  currentUser,
  allMembers,
  onClose,
  onStartDM,   // (member) => void — opens DM with that person
}) {
  const [members,   setMembers]   = useState([]);  // current channel members
  const [loading,   setLoading]   = useState(true);
  const [adding,    setAdding]    = useState(false);
  const [search,    setSearch]    = useState('');

  const isDM      = channel.type === 'dm';
  const isPrivate = channel.type === 'private';

  /* ── Load current channel members ── */
  useEffect(() => {
    supabase
      .from('chat_channel_members')
      .select('user_id')
      .eq('channel_id', channel.id)
      .then(({ data }) => {
        setMembers((data ?? []).map(r => r.user_id));
        setLoading(false);
      });
  }, [channel.id]);

  const memberSet = new Set(members);

  /* workspace members NOT already in channel */
  const available = allMembers.filter(
    m => !memberSet.has(m.user_id) && m.user_id !== currentUser?.id
  );

  const inChannel = allMembers.filter(m => memberSet.has(m.user_id));

  const filtered = available.filter(m =>
    !search || m.full_name?.toLowerCase().includes(search.toLowerCase())
  );

  const addMember = async (m) => {
    setAdding(true);
    const { error } = await supabase.from('chat_channel_members').insert({
      channel_id:   channel.id,
      user_id:      m.user_id,
      workspace_id: workspaceId,
    });
    if (!error) setMembers(prev => [...prev, m.user_id]);
    setAdding(false);
  };

  const removeMember = async (userId) => {
    if (userId === currentUser?.id) return; // can't remove yourself
    await supabase.from('chat_channel_members').delete()
      .eq('channel_id', channel.id)
      .eq('user_id', userId);
    setMembers(prev => prev.filter(id => id !== userId));
  };

  return (
    <div className="overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="modal chat-modal" style={{ maxHeight: '80vh', display: 'flex', flexDirection: 'column' }}>

        {/* Header */}
        <div className="modal-hd">
          <div style={{ fontWeight: 700, fontSize: 16 }}>
            {isDM ? 'Conversation Members' : `Members — #${channel.name}`}
          </div>
          <button className="ibtn" onClick={onClose}><X /></button>
        </div>

        <div className="modal-body" style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 20 }}>

          {/* Current members */}
          <div>
            <div style={{ fontSize: 11, fontWeight: 600, letterSpacing: '.07em', textTransform: 'uppercase', color: 'var(--text3)', marginBottom: 8 }}>
              In this channel · {loading ? '…' : inChannel.length}
            </div>
            {loading ? (
              <div style={{ color: 'var(--text3)', fontSize: 13 }}>Loading…</div>
            ) : inChannel.length === 0 ? (
              <div style={{ color: 'var(--text3)', fontSize: 13 }}>No members yet.</div>
            ) : (
              <div className="dm-member-list" style={{ gap: 4 }}>
                {inChannel.map(m => (
                  <div key={m.user_id} className="dm-member-row" style={{ cursor: 'default' }}>
                    <Avatar
                      name={m.full_name}
                      color={m.settings?.avatarColor || '#3b82f6'}
                      src={m.settings?.avatar}
                      size={32}
                    />
                    <div style={{ flex: 1 }}>
                      <div className="dm-member-name">{m.full_name}</div>
                      <div className="dm-member-role">{m.role}</div>
                    </div>
                    <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                      {/* Quick DM button */}
                      {m.user_id !== currentUser?.id && (
                        <button
                          className="ibtn"
                          title={`Message ${m.full_name}`}
                          onClick={() => { onStartDM(m); onClose(); }}
                          style={{ padding: '4px 8px', borderRadius: 6, fontSize: 11, gap: 4, background: 'var(--surface2)', border: '1px solid var(--border)' }}
                        >
                          <IconDM size={12} />
                          <span style={{ fontSize: 11 }}>DM</span>
                        </button>
                      )}
                      {/* Remove button — only for private channels, not DMs, not yourself */}
                      {isPrivate && m.user_id !== currentUser?.id && (
                        <button
                          className="ibtn"
                          title="Remove from channel"
                          onClick={() => removeMember(m.user_id)}
                          style={{ padding: '4px 6px', borderRadius: 6, color: 'var(--red)', fontSize: 11, background: 'var(--surface2)', border: '1px solid var(--border)' }}
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Add members — only for non-DM channels */}
          {!isDM && (
            <div>
              <div style={{ fontSize: 11, fontWeight: 600, letterSpacing: '.07em', textTransform: 'uppercase', color: 'var(--text3)', marginBottom: 8 }}>
                Add people
              </div>
              <input
                className="finput"
                placeholder="Search workspace members…"
                value={search}
                onChange={e => setSearch(e.target.value)}
                style={{ marginBottom: 8 }}
              />
              {filtered.length === 0 ? (
                <div style={{ color: 'var(--text3)', fontSize: 13, padding: '4px 0' }}>
                  {search ? 'No matches.' : 'Everyone is already in this channel.'}
                </div>
              ) : (
                <div className="dm-member-list" style={{ gap: 4 }}>
                  {filtered.map(m => (
                    <div key={m.user_id} className="dm-member-row" style={{ cursor: 'default' }}>
                      <Avatar
                        name={m.full_name}
                        color={m.settings?.avatarColor || '#3b82f6'}
                        src={m.settings?.avatar}
                        size={32}
                      />
                      <div style={{ flex: 1 }}>
                        <div className="dm-member-name">{m.full_name}</div>
                        <div className="dm-member-role">{m.role}</div>
                      </div>
                      <div style={{ display: 'flex', gap: 4 }}>
                        <button
                          className="ibtn"
                          title={`Message ${m.full_name}`}
                          onClick={() => { onStartDM(m); onClose(); }}
                          style={{ padding: '4px 8px', borderRadius: 6, fontSize: 11, gap: 4, background: 'var(--surface2)', border: '1px solid var(--border)' }}
                        >
                          <IconDM size={12} />
                          <span style={{ fontSize: 11 }}>DM</span>
                        </button>
                        <button
                          className="btn btn-primary"
                          style={{ padding: '4px 12px', fontSize: 12, borderRadius: 6 }}
                          onClick={() => addMember(m)}
                          disabled={adding}
                        >
                          Add
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

        </div>

        <div className="modal-ft">
          <button className="btn btn-ghost" onClick={onClose}>Done</button>
        </div>
      </div>
    </div>
  );
}
