'use client';

import { useState } from 'react';
import { supabase } from '@/lib/supabase';
import { X } from '@/components/icons';
import Avatar from '@/components/Avatar';

export default function NewDMModal({ workspaceId, userId, allMembers, channels, onCreated, onClose }) {
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');

  const targets = allMembers
    .filter(m => m.user_id !== userId)
    .filter(m => !search || m.full_name?.toLowerCase().includes(search.toLowerCase()));

  const startDM = async (target) => {
    // Check if DM already exists
    const existing = channels.find(c =>
      c.type === 'dm' &&
      (c.chat_channel_members || []).some(m => m.user_id === target.user_id)
    );
    if (existing) { onCreated(existing); onClose(); return; }

    setSaving(true);
    const { data: dmChannel, error } = await supabase
      .from('chat_channels')
      .insert({
        workspace_id: workspaceId,
        name: `dm-${[userId, target.user_id].sort().join('-')}`,
        type: 'dm',
        created_by: userId,
      })
      .select()
      .single();

    if (!error) {
      await supabase.from('chat_channel_members').insert([
        { channel_id: dmChannel.id, user_id: userId,         workspace_id: workspaceId },
        { channel_id: dmChannel.id, user_id: target.user_id, workspace_id: workspaceId },
      ]);
      onCreated({ ...dmChannel, chat_channel_members: [{ user_id: userId }, { user_id: target.user_id }] });
    }
    setSaving(false);
    onClose();
  };

  return (
    <div className="overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="modal chat-modal">
        <div className="modal-hd">
          <div style={{ fontWeight:700, fontSize:16 }}>New Direct Message</div>
          <button className="ibtn" onClick={onClose}><X /></button>
        </div>
        <div className="modal-body">
          <input
            className="finput"
            placeholder="Search members…"
            value={search}
            onChange={e => setSearch(e.target.value)}
            autoFocus
            style={{ marginBottom: 10 }}
          />
          <div className="dm-member-list">
            {targets.length === 0 && (
              <div style={{ color:'var(--text3)', fontSize:13, padding:'12px 0' }}>
                No other members in this workspace.
              </div>
            )}
            {targets.map(m => (
              <div key={m.user_id} className="dm-member-row" onClick={() => !saving && startDM(m)}>
                <Avatar
                  name={m.full_name}
                  color={m.settings?.avatarColor || '#3b82f6'}
                  src={m.settings?.avatar}
                  size={34}
                />
                <div>
                  <div className="dm-member-name">{m.full_name}</div>
                  <div className="dm-member-role">{m.role}{m.is_founder ? ' · Founder' : ''}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="modal-ft">
          <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
        </div>
      </div>
    </div>
  );
}
