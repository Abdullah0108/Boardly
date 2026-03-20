'use client';

import { useEffect, useState, useRef } from 'react';
import { supabase } from '@/lib/supabase';
import { X } from '@/components/icons';
import Avatar from '@/components/Avatar';
import MessageItem from './MessageItem';
import ChatComposer from './ChatComposer';
import { parseMentions } from '@/lib/constants';

export default function ThreadPanel({
  parentMessage,
  channelId,
  workspaceId,
  user,
  member,
  allMembers,
  onClose,
  onNotify,
  channelName,
  typingChannelRef,
  tickets,
}) {
  const [replies, setReplies]   = useState([]);
  const [loading, setLoading]   = useState(true);

  useEffect(() => {
    if (!parentMessage) return;
    setLoading(true);
    supabase
      .from('chat_messages')
      .select('*, chat_reactions(*)')
      .eq('thread_id', parentMessage.id)
      .eq('is_deleted', false)
      .order('created_at', { ascending: true })
      .then(({ data }) => {
        setReplies(data ?? []);
        setLoading(false);
      });

    // Subscribe to new replies
    const ch = supabase
      .channel(`thread:${parentMessage.id}`)
      .on('postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'chat_messages', filter: `thread_id=eq.${parentMessage.id}` },
        (payload) => setReplies(prev => prev.some(r => r.id === payload.new.id) ? prev : [...prev, payload.new])
      )
      .on('postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'chat_messages', filter: `thread_id=eq.${parentMessage.id}` },
        (payload) => setReplies(prev => prev.map(r => r.id === payload.new.id ? payload.new : r))
      )
      .subscribe();

    return () => supabase.removeChannel(ch);
  }, [parentMessage?.id]);

  const author = allMembers.find(m => m.user_id === parentMessage?.user_id);
  const authorName  = author?.full_name || 'Unknown';
  const authorColor = author?.settings?.avatarColor || '#3b82f6';
  const authorSrc   = author?.settings?.avatar || null;

  const renderParentText = (text) => {
    if (!text) return null;
    return parseMentions(text).map((p, i) =>
      p.t === 'mention' ? <span key={i} className="at">{p.v}</span> : <span key={i}>{p.v}</span>
    );
  };

  return (
    <div className="thread-panel">
      <div className="thread-panel-header">
        <span className="thread-panel-title">Thread</span>
        <button className="ibtn" onClick={onClose}><X /></button>
      </div>

      {/* Parent message preview */}
      <div className="thread-parent-msg">
        <div style={{ display:'flex', gap:8, alignItems:'flex-start' }}>
          <Avatar name={authorName} color={authorColor} src={authorSrc} size={28} />
          <div style={{ flex:1, minWidth:0 }}>
            <div style={{ display:'flex', gap:6, alignItems:'baseline', marginBottom:2 }}>
              <span style={{ fontWeight:700, fontSize:13 }}>{authorName}</span>
              <span style={{ fontSize:11, color:'var(--text3)' }}>
                {parentMessage?.created_at ? new Date(parentMessage.created_at).toLocaleTimeString('en-US', { hour:'numeric', minute:'2-digit' }) : ''}
              </span>
            </div>
            <p style={{ fontSize:13, color:'var(--text2)', lineHeight:1.55, margin:0 }}>
              {renderParentText(parentMessage?.content)}
            </p>
          </div>
        </div>
      </div>

      <div className="thread-reply-count">
        {replies.length} {replies.length === 1 ? 'Reply' : 'Replies'}
      </div>

      <div className="thread-replies">
        {loading ? (
          <div style={{ padding:20, textAlign:'center', color:'var(--text3)', fontSize:13 }}>Loading…</div>
        ) : replies.length === 0 ? (
          <div style={{ padding:20, textAlign:'center', color:'var(--text3)', fontSize:13 }}>
            No replies yet. Start the thread!
          </div>
        ) : (
          replies.map((r, i) => (
            <MessageItem
              key={r.id}
              message={r}
              member={member}
              user={user}
              allMembers={allMembers}
              isConsecutive={i > 0 && replies[i-1].user_id === r.user_id}
              onReply={null}
              onPin={null}
              onUnpin={null}
              isPinned={false}
              onDelete={(id) => setReplies(prev => prev.filter(r => r.id !== id))}
              onConvertToTask={null}
              tickets={tickets}
            />
          ))
        )}
      </div>

      <div className="thread-composer">
        <ChatComposer
          channelId={channelId}
          workspaceId={workspaceId}
          user={user}
          member={member}
          allMembers={allMembers}
          placeholder="Reply in thread…"
          threadId={parentMessage?.id}
          onSent={(msg) => setReplies(prev => prev.some(r => r.id === msg.id) ? prev : [...prev, msg])}
          onNotify={onNotify}
          channelName={channelName}
          typingChannelRef={typingChannelRef}
        />
      </div>
    </div>
  );
}
