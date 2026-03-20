'use client';

import { useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import MessageItem from './MessageItem';

const fmtDay = (d) => {
  if (!d) return '';
  const date = new Date(d);
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return 'Today';
  if (date.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
};

// 5-minute window for consecutive grouping
const isConsecutive = (prev, curr) => {
  if (!prev || prev.user_id !== curr.user_id) return false;
  return new Date(curr.created_at) - new Date(prev.created_at) < 5 * 60 * 1000;
};

export default function MessageList({
  messages,
  setMessages,
  channelId,
  loading,
  member,
  user,
  allMembers,
  pinnedIds,
  onReply,
  onPin,
  onUnpin,
  onConvertToTask,
  onOpenTicket,
  tickets,
  searchQuery,
}) {
  const bottomRef = useRef(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const containerRef = useRef(null);

  // Scroll to bottom on new messages
  useEffect(() => {
    if (!loading) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages.length, loading]);

  const loadMore = async () => {
    if (loadingMore || !hasMore || messages.length === 0) return;
    setLoadingMore(true);
    const oldest = messages[0]?.created_at;
    const { data } = await supabase
      .from('chat_messages')
      .select('*, chat_reactions(*)')
      .eq('channel_id', channelId)
      .eq('is_deleted', false)
      .is('thread_id', null)
      .lt('created_at', oldest)
      .order('created_at', { ascending: false })
      .limit(50);
    if (data && data.length > 0) {
      setMessages(prev => [...data.reverse(), ...prev]);
      if (data.length < 50) setHasMore(false);
    } else {
      setHasMore(false);
    }
    setLoadingMore(false);
  };

  // Filter by search
  const filtered = searchQuery
    ? messages.filter(m => m.content?.toLowerCase().includes(searchQuery.toLowerCase()))
    : messages;

  // Group messages by day and mark consecutive
  const groups = [];
  let lastDay = null;
  for (let i = 0; i < filtered.length; i++) {
    const msg = filtered[i];
    const day = msg.created_at ? new Date(msg.created_at).toDateString() : null;
    if (day && day !== lastDay) {
      groups.push({ type: 'day', label: fmtDay(msg.created_at), key: day });
      lastDay = day;
    }
    const prev = i > 0 ? filtered[i - 1] : null;
    groups.push({ type: 'msg', msg, consecutive: isConsecutive(prev, msg) });
  }

  if (loading) {
    return (
      <div className="msg-list" style={{ alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ color: 'var(--text3)', fontSize: 13 }}>Loading messages…</div>
      </div>
    );
  }

  if (filtered.length === 0 && !loading) {
    return (
      <div className="msg-list">
        <div className="chat-empty">
          <div className="chat-empty-title">{searchQuery ? 'No results' : 'No messages yet'}</div>
          <div className="chat-empty-sub">
            {searchQuery ? `Nothing matches "${searchQuery}"` : 'Be the first to say something!'}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="msg-list" ref={containerRef}>
      {hasMore && (
        <button className="msg-load-more" onClick={loadMore} disabled={loadingMore}>
          {loadingMore ? 'Loading…' : 'Load earlier messages'}
        </button>
      )}
      <div className="msg-list-inner">
        {groups.map((g, i) => {
          if (g.type === 'day') {
            return <div key={g.key} className="msg-day-sep">{g.label}</div>;
          }
          return (
            <MessageItem
              key={g.msg.id}
              message={g.msg}
              member={member}
              user={user}
              allMembers={allMembers}
              isConsecutive={g.consecutive}
              onReply={onReply}
              onPin={onPin}
              onUnpin={onUnpin}
              isPinned={pinnedIds.has(g.msg.id)}
              onDelete={(id) => setMessages(prev => prev.filter(m => m.id !== id))}
              onConvertToTask={onConvertToTask}
              onOpenTicket={onOpenTicket}
              tickets={tickets}
            />
          );
        })}
      </div>
      <div ref={bottomRef} />
    </div>
  );
}
