'use client';

import { X, IconPin2 } from '@/components/icons';

export default function PinnedPanel({ pins, allMembers, onClose, onJump }) {
  const getAuthor = (pin) => {
    const msg = pin.chat_messages;
    if (!msg) return 'Unknown';
    const m = allMembers.find(a => a.user_id === msg.user_id);
    return m?.full_name || 'Unknown';
  };

  return (
    <div className="pinned-panel">
      <div className="pinned-panel-header">
        <div style={{ display:'flex', alignItems:'center', gap:6 }}>
          <IconPin2 size={14} />
          Pinned Messages ({pins.length})
        </div>
        <button className="ibtn" onClick={onClose}><X /></button>
      </div>
      {pins.length === 0 ? (
        <div style={{ padding:20, textAlign:'center', color:'var(--text3)', fontSize:13 }}>
          No pinned messages in this channel.
        </div>
      ) : (
        pins.map(pin => {
          const msg = pin.chat_messages || pin;
          return (
            <div key={pin.id} className="pinned-item" onClick={() => onJump?.(msg)}>
              <div className="pinned-item-meta">
                {getAuthor(pin)} · {msg.created_at ? new Date(msg.created_at).toLocaleDateString('en-US', { month:'short', day:'numeric' }) : ''}
              </div>
              <div className="pinned-item-text">
                {msg.content?.slice(0, 120)}{msg.content?.length > 120 ? '…' : ''}
              </div>
            </div>
          );
        })
      )}
    </div>
  );
}
