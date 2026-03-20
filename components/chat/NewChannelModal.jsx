'use client';

import { useState } from 'react';
import { supabase } from '@/lib/supabase';
import { X, IconHash, IconLock } from '@/components/icons';

export default function NewChannelModal({ workspaceId, userId, onCreated, onClose }) {
  const [name, setName]         = useState('');
  const [desc, setDesc]         = useState('');
  const [type, setType]         = useState('public');
  const [saving, setSaving]     = useState(false);
  const [error, setError]       = useState('');

  const submit = async () => {
    const slug = name.trim().toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
    if (!slug) { setError('Channel name is required'); return; }
    setSaving(true);
    setError('');

    const { data, error: err } = await supabase
      .from('chat_channels')
      .insert({ workspace_id: workspaceId, name: slug, description: desc.trim() || null, type, created_by: userId })
      .select()
      .single();

    if (err) {
      setError(err.message.includes('unique') ? 'A channel with that name already exists' : err.message);
      setSaving(false);
      return;
    }

    // For private channels, add creator as member
    if (type === 'private') {
      await supabase.from('chat_channel_members').insert({
        channel_id: data.id, user_id: userId, workspace_id: workspaceId,
      });
    }

    onCreated(data);
    onClose();
  };

  return (
    <div className="overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="modal chat-modal">
        <div className="modal-hd">
          <div style={{ fontWeight:700, fontSize:16 }}>Create a channel</div>
          <button className="ibtn" onClick={onClose}><X /></button>
        </div>
        <div className="modal-body">
          <div className="channel-type-row">
            <button
              className={`channel-type-btn${type === 'public' ? ' selected' : ''}`}
              onClick={() => setType('public')}
            >
              <div className="channel-type-icon"><IconHash size={18} /></div>
              <div className="channel-type-label">Public</div>
              <div className="channel-type-desc">Anyone in the workspace can join</div>
            </button>
            <button
              className={`channel-type-btn${type === 'private' ? ' selected' : ''}`}
              onClick={() => setType('private')}
            >
              <div className="channel-type-icon"><IconLock size={18} /></div>
              <div className="channel-type-label">Private</div>
              <div className="channel-type-desc">Only invited members can see it</div>
            </button>
          </div>

          <div className="field">
            <label className="flabel">Channel name</label>
            <div style={{ position:'relative' }}>
              <span style={{ position:'absolute', left:10, top:'50%', transform:'translateY(-50%)', color:'var(--text3)' }}>
                <IconHash size={12} />
              </span>
              <input
                className="finput"
                style={{ paddingLeft:28 }}
                placeholder="e.g. marketing, design, general"
                value={name}
                onChange={e => setName(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && submit()}
                maxLength={40}
                autoFocus
              />
            </div>
          </div>

          <div className="field">
            <label className="flabel">Description <span style={{ color:'var(--text3)',fontWeight:400 }}>(optional)</span></label>
            <input
              className="finput"
              placeholder="What is this channel for?"
              value={desc}
              onChange={e => setDesc(e.target.value)}
              maxLength={160}
            />
          </div>

          {error && <div style={{ color:'var(--red)', fontSize:12 }}>{error}</div>}
        </div>
        <div className="modal-ft">
          <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" onClick={submit} disabled={saving || !name.trim()}>
            {saving ? 'Creating…' : 'Create Channel'}
          </button>
        </div>
      </div>
    </div>
  );
}
