'use client';

import { useState, useRef, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { parseMentions } from '@/lib/constants';
import Avatar from '@/components/Avatar';
import Lightbox from '@/components/Lightbox';
import { IconReply, IconPin2, IconEdit2, Trash, IconSmile, IconTaskAdd } from '@/components/icons';
import ConfirmModal from '@/components/ConfirmModal';

const EMOJI_QUICK = ['👍','❤️','😂','🎉','🔥','✅'];

const fmtTime = (d) => {
  if (!d) return '';
  const diff = Date.now() - new Date(d).getTime();
  if (diff < 60000)  return 'just now';
  if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
  if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`;
  return new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
};

export default function MessageItem({
  message,
  member,         // current user's member record
  user,           // current auth user
  allMembers,
  isConsecutive,  // same author within 5 mins of previous
  onReply,        // (message) => open thread panel
  onPin,          // (message) => pin it
  onUnpin,        // (message) => unpin it
  isPinned,
  onDelete,
  onConvertToTask,
  onOpenTicket,   // (ticketId) => open ticket
  tickets,        // for ticket preview cards in messages
}) {
  const [editing, setEditing]     = useState(false);
  const [editText, setEditText]   = useState(message.content);
  const [showEmojiBar, setShowEmojiBar] = useState(false);
  const [lightbox, setLightbox]   = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const editRef = useRef(null);

  useEffect(() => {
    if (editing && editRef.current) {
      editRef.current.focus();
      editRef.current.setSelectionRange(editText.length, editText.length);
    }
  }, [editing]);

  const isOwn = message.user_id === user?.id;
  const author = allMembers.find(m => m.user_id === message.user_id);
  const authorName  = author?.full_name || message.author_name || 'Unknown';
  const authorColor = author?.settings?.avatarColor || '#3b82f6';
  const authorSrc   = author?.settings?.avatar || null;

  // Group reactions by emoji
  const reactions = message.chat_reactions || [];
  const reactionMap = {};
  for (const r of reactions) {
    if (!reactionMap[r.emoji]) reactionMap[r.emoji] = { count: 0, mine: false };
    reactionMap[r.emoji].count++;
    if (r.user_id === user?.id) reactionMap[r.emoji].mine = true;
  }

  const toggleReaction = async (emoji) => {
    const existing = reactions.find(r => r.emoji === emoji && r.user_id === user.id);
    if (existing) {
      await supabase.from('chat_reactions').delete().eq('id', existing.id);
    } else {
      await supabase.from('chat_reactions').insert({
        message_id:   message.id,
        user_id:      user.id,
        workspace_id: message.workspace_id,
        emoji,
      });
    }
  };

  const addReaction = (emoji) => {
    toggleReaction(emoji);
    setShowEmojiBar(false);
  };

  const saveEdit = async () => {
    const content = editText.trim();
    if (!content) return;
    await supabase.from('chat_messages')
      .update({ content, is_edited: true, edited_at: new Date().toISOString() })
      .eq('id', message.id);
    setEditing(false);
  };

  const softDelete = async () => {
    await supabase.from('chat_messages')
      .update({ is_deleted: true, content: '' })
      .eq('id', message.id);
    onDelete?.(message.id);
  };

  // Render @mentions
  const renderText = (text) => {
    if (!text) return null;
    const parts = parseMentions(text);
    return parts.map((p, i) =>
      p.t === 'mention'
        ? <span key={i} className="at">{p.v}</span>
        : <span key={i}>{p.v}</span>
    );
  };

  // Linked ticket card preview
  const linkedTicket = message.metadata?.ticket_id
    ? tickets?.find(t => t.id === message.metadata.ticket_id)
    : null;

  const threadCount = message.thread_count || 0;

  if (message.is_deleted) {
    return (
      <div className={`msg-item${isConsecutive ? ' consecutive' : ''}`}>
        <div className="msg-avatar-col" />
        <div className="msg-content">
          <p className="msg-deleted">This message was deleted</p>
        </div>
      </div>
    );
  }

  return (
    <>
      <div className={`msg-item${isConsecutive ? ' consecutive' : ''}`}>
        {/* Hover toolbar */}
        <div className="msg-toolbar">
          <button className="toolbar-btn" title="Add reaction" onClick={() => setShowEmojiBar(s => !s)}>
            <IconSmile size={13} />
          </button>
          {!message.thread_id && (
            <button className="toolbar-btn" title="Reply in thread" onClick={() => onReply?.(message)}>
              <IconReply size={13} />
            </button>
          )}
          <button
            className="toolbar-btn"
            title={isPinned ? 'Unpin' : 'Pin message'}
            onClick={() => isPinned ? onUnpin?.(message) : onPin?.(message)}
          >
            <IconPin2 size={13} />
          </button>
          {isOwn && (
            <button className="toolbar-btn" title="Edit" onClick={() => setEditing(true)}>
              <IconEdit2 size={13} />
            </button>
          )}
          <button className="toolbar-btn" title="Convert to task" onClick={() => onConvertToTask?.(message)}>
            <IconTaskAdd size={13} />
          </button>
          {isOwn && (
            <button className="toolbar-btn" title="Delete" style={{ color: 'var(--red)' }} onClick={() => setConfirmDelete(true)}>
              <Trash />
            </button>
          )}
          {/* Quick emoji reactions */}
          {showEmojiBar && (
            <div style={{ display:'flex', gap:2, padding:'0 4px' }}>
              {EMOJI_QUICK.map(e => (
                <button key={e} className="emoji-btn" style={{ width:24, height:24, fontSize:14 }} onMouseDown={() => addReaction(e)}>{e}</button>
              ))}
            </div>
          )}
        </div>

        <div className="msg-avatar-col">
          {!isConsecutive && (
            <Avatar name={authorName} color={authorColor} src={authorSrc} size={32} />
          )}
        </div>

        <div className="msg-content">
          {!isConsecutive && (
            <div className="msg-meta">
              <span className="msg-author">{authorName}</span>
              <span className="msg-time">{fmtTime(message.created_at)}</span>
              {message.is_edited && <span className="msg-edited-tag">(edited)</span>}
              {isPinned && (
                <span style={{ fontSize:10, color:'var(--accent)', fontWeight:700, marginLeft:2 }}>📌 pinned</span>
              )}
            </div>
          )}

          {editing ? (
            <div>
              <textarea
                ref={editRef}
                className="msg-edit-input"
                value={editText}
                onChange={e => setEditText(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); saveEdit(); }
                  if (e.key === 'Escape') setEditing(false);
                }}
                rows={2}
              />
              <div className="msg-edit-actions">
                <span>Press <strong>Enter</strong> to save · <strong>Esc</strong> to cancel</span>
              </div>
            </div>
          ) : (
            <p className="msg-text">{renderText(message.content)}</p>
          )}

          {/* Attachments */}
          {message.attachments?.length > 0 && (
            <div className="msg-attachments">
              {message.attachments.map((att, i) => (
                att.type?.startsWith('image/') ? (
                  <img
                    key={i} src={att.url} alt={att.name}
                    className="msg-att-thumb"
                    onClick={() => setLightbox({ url: att.url, name: att.name })}
                  />
                ) : (
                  <a key={i} href={att.url} target="_blank" rel="noopener noreferrer" className="msg-att-file">
                    📄 {att.name}
                  </a>
                )
              ))}
            </div>
          )}

          {/* Linked ticket card */}
          {linkedTicket && (
            <div className="msg-ticket-card" onClick={() => onOpenTicket?.(linkedTicket)}>
              <div className="msg-ticket-card-label">Ticket</div>
              <div className="msg-ticket-card-title">{linkedTicket.title}</div>
            </div>
          )}

          {/* Reactions */}
          {Object.keys(reactionMap).length > 0 && (
            <div className="msg-reactions">
              {Object.entries(reactionMap).map(([emoji, data]) => (
                <button
                  key={emoji}
                  className={`reaction-chip${data.mine ? ' mine' : ''}`}
                  onClick={() => toggleReaction(emoji)}
                  title={data.mine ? 'Remove reaction' : 'Add reaction'}
                >
                  {emoji}
                  <span className="reaction-chip-count">{data.count}</span>
                </button>
              ))}
            </div>
          )}

          {/* Thread reply pill */}
          {!message.thread_id && threadCount > 0 && (
            <button className="msg-thread-pill" onClick={() => onReply?.(message)}>
              <IconReply size={11} />
              {threadCount} {threadCount === 1 ? 'reply' : 'replies'}
            </button>
          )}
        </div>
      </div>

      {lightbox && (
        <Lightbox src={lightbox.url} alt={lightbox.name} onClose={() => setLightbox(null)} />
      )}
      {confirmDelete && (
        <ConfirmModal
          title="Delete message?"
          message="This message will be removed for everyone."
          confirmLabel="Delete"
          danger
          onConfirm={softDelete}
          onCancel={() => setConfirmDelete(false)}
        />
      )}
    </>
  );
}
