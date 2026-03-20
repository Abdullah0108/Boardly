'use client';

import { IconHash, IconLock, IconDM, Plus } from '@/components/icons';
import Avatar from '@/components/Avatar';

export default function ChannelList({
  channels,
  activeChannelId,
  setActiveChannelId,
  unreadCounts,
  user,
  allMembers,
  onNewChannel,
  onNewDM,
  onNewDMWith,
}) {
  const totalUnread = Object.values(unreadCounts).reduce((s, c) => s + c, 0);

  // Separate by type
  const publicChannels = channels.filter(c => c.type === 'public' && !c.is_archived);
  const teamChannels   = channels.filter(c => c.type === 'team'   && !c.is_archived);
  const dmChannels     = channels.filter(c => c.type === 'dm'     && !c.is_archived);
  const privateChannels = channels.filter(c => c.type === 'private' && !c.is_archived);

  const getDmPartner = (ch) => {
    const members = ch.chat_channel_members || [];
    const other = members.find(m => m.user_id !== user?.id);
    if (!other) return null;
    return allMembers.find(m => m.user_id === other.user_id) || null;
  };

  const renderChannel = (ch) => {
    const unread = unreadCounts[ch.id] || 0;
    const isActive = ch.id === activeChannelId;
    const isDM = ch.type === 'dm';
    const partner = isDM ? getDmPartner(ch) : null;

    return (
      <button
        key={ch.id}
        className={`ch-item${isActive ? ' active' : ''}${unread > 0 && !isActive ? ' unread' : ''}`}
        onClick={() => setActiveChannelId(ch.id)}
      >
        {isDM ? (
          <>
            <div
              className="ch-dm-av"
              style={{ background: partner?.settings?.avatarColor || '#3b82f6' }}
            >
              {(partner?.full_name || '?').slice(0, 1).toUpperCase()}
            </div>
            <span className="ch-item-name">
              {partner?.full_name || 'Unknown'}
            </span>
          </>
        ) : (
          <>
            {ch.type === 'private' ? <IconLock size={12} /> : <IconHash size={12} />}
            <span className="ch-item-name">{ch.name}</span>
          </>
        )}
        {unread > 0 && !isActive && (
          <span className="ch-unread-badge">{unread > 99 ? '99+' : unread}</span>
        )}
      </button>
    );
  };

  return (
    <div className="chat-sidebar">
      <div className="chat-sidebar-header">
        <span className="chat-sidebar-title">Chat</span>
        {totalUnread > 0 && (
          <span className="ch-unread-badge">{totalUnread > 99 ? '99+' : totalUnread}</span>
        )}
      </div>

      {/* Public channels */}
      {publicChannels.length > 0 && (
        <div className="chat-section">
          <div className="chat-section-label">
            Channels
            <button className="chat-section-add" title="New channel" onClick={onNewChannel}>
              <Plus />
            </button>
          </div>
          {publicChannels.map(renderChannel)}
        </div>
      )}
      {publicChannels.length === 0 && (
        <div className="chat-section">
          <div className="chat-section-label">
            Channels
            <button className="chat-section-add" title="New channel" onClick={onNewChannel}>
              <Plus />
            </button>
          </div>
        </div>
      )}

      {/* Team channels */}
      {teamChannels.length > 0 && (
        <div className="chat-section">
          <div className="chat-section-label">Team Channels</div>
          {teamChannels.map(renderChannel)}
        </div>
      )}

      {/* Private channels */}
      {privateChannels.length > 0 && (
        <div className="chat-section">
          <div className="chat-section-label">Private</div>
          {privateChannels.map(renderChannel)}
        </div>
      )}

      {/* Direct Messages + Team Members */}
      <div className="chat-section">
        <div className="chat-section-label">
          Direct Messages
          <button className="chat-section-add" title="New direct message" onClick={onNewDM}>
            <Plus />
          </button>
        </div>

        {/* Active DM channels (with unread counts) */}
        {dmChannels.map(renderChannel)}

        {/* All workspace members — click to open/create DM */}
        {allMembers
          .filter(m => m.user_id !== user?.id)
          .map(m => {
            // Check if a DM already exists with this person
            const existingDM = dmChannels.find(ch =>
              (ch.chat_channel_members || []).some(cm => cm.user_id === m.user_id)
            );
            // Skip if already shown above as an active DM channel
            if (existingDM) return null;

            return (
              <button
                key={m.user_id}
                className="ch-item"
                onClick={() => onNewDMWith?.(m)}
                title={`Message ${m.full_name}`}
              >
                <div
                  className="ch-dm-av"
                  style={{ background: m.settings?.avatarColor || '#3b82f6' }}
                >
                  {(m.full_name || '?').slice(0, 1).toUpperCase()}
                </div>
                <span className="ch-item-name">{m.full_name}</span>
              </button>
            );
          })}
      </div>
    </div>
  );
}
