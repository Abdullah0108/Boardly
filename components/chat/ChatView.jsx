'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import { X, IconHash, IconLock, IconPin2, IconDM, IconUsers } from '@/components/icons';
import ChannelList          from './ChannelList';
import MessageList          from './MessageList';
import ChatComposer         from './ChatComposer';
import ThreadPanel          from './ThreadPanel';
import PinnedPanel          from './PinnedPanel';
import NewChannelModal      from './NewChannelModal';
import NewDMModal           from './NewDMModal';
import ChannelMembersModal  from './ChannelMembersModal';

/* search SVG inline — no new icon needed */
const SearchIcon = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
  </svg>
);

export default function ChatView({
  workspace,
  member,
  user,
  allMembers,
  channels,
  setChannels,
  activeChannelId,
  setActiveChannelId,
  messages,
  setMessages,
  chatLoading,
  unreadCounts,
  setUnreadCounts,
  typingUsers,
  setTypingUsers,
  onNotify,
  tickets,
  todos,
  setTodos,
}) {
  const [threadMsg,     setThreadMsg]     = useState(null);
  const [pinnedMsgs,    setPinnedMsgs]    = useState([]);
  const [showPins,      setShowPins]      = useState(false);
  const [showNewCh,     setShowNewCh]     = useState(false);
  const [showNewDM,     setShowNewDM]     = useState(false);
  const [showMembers,   setShowMembers]   = useState(false);
  const [searchQuery,   setSearchQuery]   = useState('');
  const [showSearch,    setShowSearch]    = useState(false);
  const typingChannelRef = useRef(null);

  const activeChannel = channels.find(c => c.id === activeChannelId) || null;

  // Keep typingChannelRef up-to-date so composer can broadcast
  useEffect(() => {
    if (!activeChannelId) return;
    const ch = supabase
      .channel(`typing:${activeChannelId}`)
      .on('broadcast', { event: 'typing' }, ({ payload }) => {
        if (payload.user_id === user?.id) return;
        setTypingUsers(prev => {
          const filtered = prev.filter(u => u.user_id !== payload.user_id);
          if (payload.is_typing) return [...filtered, { user_id: payload.user_id, name: payload.name }];
          return filtered;
        });
      })
      .subscribe();
    typingChannelRef.current = ch;
    return () => {
      supabase.removeChannel(ch);
      typingChannelRef.current = null;
      setTypingUsers([]);
    };
  }, [activeChannelId, user?.id]);

  // Load pinned messages when channel changes
  useEffect(() => {
    if (!activeChannelId) return;
    setPinnedMsgs([]);
    supabase
      .from('chat_pins')
      .select('*, chat_messages(*)')
      .eq('channel_id', activeChannelId)
      .order('pinned_at', { ascending: false })
      .then(({ data }) => setPinnedMsgs(data ?? []));
  }, [activeChannelId]);

  const pinnedIds = new Set(pinnedMsgs.map(p => p.message_id));

  const pinMessage = async (msg) => {
    const { data } = await supabase.from('chat_pins').insert({
      channel_id:   activeChannelId,
      message_id:   msg.id,
      workspace_id: workspace.id,
      pinned_by:    user.id,
    }).select('*, chat_messages(*)').single();
    if (data) setPinnedMsgs(prev => [data, ...prev]);
  };

  const unpinMessage = async (msg) => {
    await supabase.from('chat_pins').delete()
      .eq('channel_id', activeChannelId).eq('message_id', msg.id);
    setPinnedMsgs(prev => prev.filter(p => p.message_id !== msg.id));
  };

  const convertToTask = async (msg) => {
    const { data, error } = await supabase.from('todos').insert({
      user_id:      user.id,
      workspace_id: workspace.id,
      text:         msg.content.slice(0, 200),
      description:  `From chat: #${activeChannel?.name || ''}`,
      priority:     'none',
      is_done:      false,
      attachments:  msg.attachments || [],
    }).select().single();
    if (!error && data) {
      setTodos?.(prev => [data, ...prev]);
      // Update message metadata to record conversion
      await supabase.from('chat_messages').update({
        metadata: { ...msg.metadata, converted_task_id: data.id },
      }).eq('id', msg.id);
    }
  };

  // Auto-select first channel if none active
  useEffect(() => {
    if (!activeChannelId && channels.length > 0) {
      setActiveChannelId(channels[0].id);
    }
  }, [channels, activeChannelId]);

  const channelIcon = activeChannel?.type === 'private' ? <IconLock size={14} />
    : activeChannel?.type === 'dm' ? <IconDM size={14} />
    : <IconHash size={14} />;

  // DM partner name
  const getDmName = (ch) => {
    if (!ch || ch.type !== 'dm') return ch?.name;
    const other = (ch.chat_channel_members || []).find(m => m.user_id !== user?.id);
    if (!other) return 'Direct Message';
    return allMembers.find(m => m.user_id === other.user_id)?.full_name || 'Direct Message';
  };

  const displayName = activeChannel?.type === 'dm' ? getDmName(activeChannel) : activeChannel?.name;

  // Start or open a DM with a member (called from ChannelMembersModal)
  const startDMWith = async (target) => {
    const existing = channels.find(c =>
      c.type === 'dm' &&
      (c.chat_channel_members || []).some(m => m.user_id === target.user_id)
    );
    if (existing) { setActiveChannelId(existing.id); return; }

    const { data: dmChannel, error } = await supabase
      .from('chat_channels')
      .insert({
        workspace_id: workspace.id,
        name: `dm-${[user.id, target.user_id].sort().join('-')}`,
        type: 'dm',
        created_by: user.id,
      })
      .select()
      .single();

    if (!error) {
      await supabase.from('chat_channel_members').insert([
        { channel_id: dmChannel.id, user_id: user.id,         workspace_id: workspace.id },
        { channel_id: dmChannel.id, user_id: target.user_id,  workspace_id: workspace.id },
      ]);
      const newCh = { ...dmChannel, chat_channel_members: [{ user_id: user.id }, { user_id: target.user_id }] };
      setChannels(prev => prev.some(c => c.id === newCh.id) ? prev : [...prev, newCh]);
      setActiveChannelId(dmChannel.id);
    }
  };

  return (
    <div className="chat-layout">
      {/* Channel list */}
      <ChannelList
        channels={channels}
        activeChannelId={activeChannelId}
        setActiveChannelId={(id) => {
          setActiveChannelId(id);
          setThreadMsg(null);
          setShowPins(false);
          setShowMembers(false);
          setSearchQuery('');
          setShowSearch(false);
        }}
        unreadCounts={unreadCounts}
        user={user}
        allMembers={allMembers}
        onNewChannel={() => setShowNewCh(true)}
        onNewDM={() => setShowNewDM(true)}
        onNewDMWith={(target) => startDMWith(target)}
      />

      {/* Main chat column */}
      <div className="chat-main" style={{ position: 'relative' }}>
        {/* Header */}
        {activeChannel && (
          <div className="chat-header">
            <span style={{ color: 'var(--text3)', flexShrink: 0 }}>{channelIcon}</span>
            <span className="chat-header-name">{displayName}</span>
            {activeChannel.description && (
              <span className="chat-header-desc"> — {activeChannel.description}</span>
            )}
            <div className="chat-header-actions">
              <button
                className="ibtn"
                title="Search messages"
                onClick={() => setShowSearch(s => !s)}
                style={{ color: showSearch ? 'var(--accent)' : undefined }}
              >
                <SearchIcon />
              </button>
              <button
                className="ibtn"
                title="Members"
                onClick={() => setShowMembers(s => !s)}
                style={{ color: showMembers ? 'var(--accent)' : undefined }}
              >
                <IconUsers size={14} />
              </button>
              <button
                className="ibtn"
                title="Pinned messages"
                onClick={() => setShowPins(s => !s)}
                style={{ color: showPins ? 'var(--accent)' : undefined, position:'relative' }}
              >
                <IconPin2 size={14} />
                {pinnedMsgs.length > 0 && (
                  <span style={{
                    position:'absolute', top:-2, right:-2, width:8, height:8,
                    borderRadius:'50%', background:'var(--accent)', display:'block',
                  }} />
                )}
              </button>
            </div>
          </div>
        )}

        {/* Search bar */}
        {showSearch && activeChannel && (
          <div style={{ padding: '8px 16px', borderBottom: '1px solid var(--border)' }}>
            <div className="chat-search-bar">
              <SearchIcon />
              <input
                className="chat-search-input"
                placeholder="Search messages…"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                autoFocus
              />
              {searchQuery && (
                <button className="ibtn" onClick={() => setSearchQuery('')} style={{ padding: 2 }}>
                  <X />
                </button>
              )}
            </div>
          </div>
        )}

        {/* No channel selected */}
        {!activeChannel && (
          <div className="chat-empty">
            <div className="chat-empty-icon">💬</div>
            <div className="chat-empty-title">Welcome to Chat</div>
            <div className="chat-empty-sub">
              Select a channel from the sidebar or create a new one to get started.
            </div>
            <button className="btn btn-primary" style={{ marginTop:8 }} onClick={() => setShowNewCh(true)}>
              Create a channel
            </button>
          </div>
        )}

        {/* Messages + Composer */}
        {activeChannel && (
          <>
            <MessageList
              messages={messages}
              setMessages={setMessages}
              channelId={activeChannelId}
              loading={chatLoading}
              member={member}
              user={user}
              allMembers={allMembers}
              pinnedIds={pinnedIds}
              onReply={setThreadMsg}
              onPin={pinMessage}
              onUnpin={unpinMessage}
              onConvertToTask={convertToTask}
              onOpenTicket={null}
              tickets={tickets}
              searchQuery={searchQuery}
            />

            {/* Typing indicator */}
            <div className="chat-typing">
              {typingUsers.length > 0 && (
                <>
                  <div className="typing-dots">
                    <div className="typing-dot" />
                    <div className="typing-dot" />
                    <div className="typing-dot" />
                  </div>
                  <span>
                    {typingUsers.length === 1
                      ? `${typingUsers[0].name} is typing…`
                      : `${typingUsers.map(u => u.name).join(', ')} are typing…`}
                  </span>
                </>
              )}
            </div>

            <ChatComposer
              channelId={activeChannelId}
              workspaceId={workspace.id}
              user={user}
              member={member}
              allMembers={allMembers}
              placeholder={`Message ${activeChannel.type === 'dm' ? getDmName(activeChannel) : '#' + activeChannel.name}`}
              onSent={(msg) => {
                setMessages(prev => prev.some(m => m.id === msg.id) ? prev : [...prev, msg]);
                // Clear unread for this channel
                setUnreadCounts(prev => ({ ...prev, [activeChannelId]: 0 }));
              }}
              onNotify={onNotify}
              channelName={activeChannel.name}
              typingChannelRef={typingChannelRef}
            />
          </>
        )}

        {/* Pinned panel overlay */}
        {showPins && activeChannel && (
          <PinnedPanel
            pins={pinnedMsgs}
            allMembers={allMembers}
            onClose={() => setShowPins(false)}
            onJump={(msg) => {
              setShowPins(false);
              // Highlight or scroll to message — basic implementation
            }}
          />
        )}
      </div>

      {/* Thread panel */}
      {threadMsg && (
        <ThreadPanel
          parentMessage={threadMsg}
          channelId={activeChannelId}
          workspaceId={workspace.id}
          user={user}
          member={member}
          allMembers={allMembers}
          onClose={() => setThreadMsg(null)}
          onNotify={onNotify}
          channelName={activeChannel?.name || ''}
          typingChannelRef={typingChannelRef}
          tickets={tickets}
        />
      )}

      {/* Modals */}
      {showNewCh && (
        <NewChannelModal
          workspaceId={workspace.id}
          userId={user.id}
          onCreated={(ch) => {
            setChannels(prev => [...prev, { ...ch, chat_channel_members: [] }]);
            setActiveChannelId(ch.id);
          }}
          onClose={() => setShowNewCh(false)}
        />
      )}
      {showNewDM && (
        <NewDMModal
          workspaceId={workspace.id}
          userId={user.id}
          allMembers={allMembers}
          channels={channels}
          onCreated={(ch) => {
            setChannels(prev => prev.some(c => c.id === ch.id) ? prev : [...prev, ch]);
            setActiveChannelId(ch.id);
          }}
          onClose={() => setShowNewDM(false)}
        />
      )}
      {showMembers && activeChannel && (
        <ChannelMembersModal
          channel={activeChannel}
          workspaceId={workspace.id}
          currentUser={user}
          allMembers={allMembers}
          onClose={() => setShowMembers(false)}
          onStartDM={(target) => startDMWith(target)}
        />
      )}
    </div>
  );
}
