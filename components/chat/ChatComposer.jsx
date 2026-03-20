'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import { parseMentions } from '@/lib/constants';
import Avatar from '@/components/Avatar';
import { Send, Paperclip, IconSmile, IconAtSign } from '@/components/icons';

const EMOJI_LIST = ['👍','❤️','😂','🎉','🔥','👀','✅','⚡','🚀','💯','😎','🤔','👏','🙏','😍','🥳','💪','🤝','🎯','✨'];

export default function ChatComposer({
  channelId,
  workspaceId,
  user,
  member,
  allMembers,
  placeholder = 'Message…',
  threadId = null,          // set when replying in a thread
  onSent,                   // callback after message is inserted
  onNotify,                 // for @mention notifications
  channelName = 'channel',
  typingChannelRef,         // ref to the realtime channel for broadcast
}) {
  const [text, setText] = useState('');
  const [attachments, setAttachments] = useState([]);
  const [sending, setSending] = useState(false);
  const [showEmoji, setShowEmoji] = useState(false);
  const [showMention, setShowMention] = useState(false);
  const [mentionQuery, setMentionQuery] = useState('');
  const [mentionStart, setMentionStart] = useState(-1);
  const textareaRef = useRef(null);
  const fileRef = useRef(null);
  const typingTimerRef = useRef(null);
  const emojiRef = useRef(null);

  // Auto-resize textarea
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = Math.min(el.scrollHeight, 180) + 'px';
  }, [text]);

  // Close emoji picker on outside click
  useEffect(() => {
    const handler = (e) => {
      if (emojiRef.current && !emojiRef.current.contains(e.target)) setShowEmoji(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const broadcastTyping = useCallback((isTyping) => {
    if (!typingChannelRef?.current) return;
    typingChannelRef.current.send({
      type: 'broadcast', event: 'typing',
      payload: { user_id: user.id, name: member?.full_name || 'Someone', is_typing: isTyping },
    });
  }, [user, member, typingChannelRef]);

  const handleChange = (e) => {
    const val = e.target.value;
    setText(val);

    // Typing indicator
    broadcastTyping(true);
    clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(() => broadcastTyping(false), 2000);

    // @mention detection
    const pos = e.target.selectionStart;
    const textBefore = val.slice(0, pos);
    const atIdx = textBefore.lastIndexOf('@');
    if (atIdx !== -1 && (atIdx === 0 || /\s/.test(textBefore[atIdx - 1]))) {
      const query = textBefore.slice(atIdx + 1);
      if (!query.includes(' ')) {
        setMentionQuery(query);
        setMentionStart(atIdx);
        setShowMention(true);
        return;
      }
    }
    setShowMention(false);
  };

  const insertMention = (mem) => {
    const before = text.slice(0, mentionStart);
    const after  = text.slice(textareaRef.current.selectionStart);
    setText(before + '@' + mem.full_name + ' ' + after);
    setShowMention(false);
    textareaRef.current.focus();
  };

  const mentionMatches = allMembers.filter(
    (m) => m.user_id !== user.id && m.full_name?.toLowerCase().includes(mentionQuery.toLowerCase())
  ).slice(0, 6);

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      send();
    }
    if (e.key === 'Escape') { setShowMention(false); setShowEmoji(false); }
  };

  const handleFileChange = async (e) => {
    const files = Array.from(e.target.files);
    for (const file of files) {
      if (!file.type.match(/image\/(png|jpe?g|gif|webp)|application\/pdf/)) continue;
      if (file.size > 10_000_000) continue;
      const ext = file.name.split('.').pop();
      const path = `${user.id}/${Date.now()}_${Math.random().toString(36).slice(2)}.${ext}`;
      const { error } = await supabase.storage.from('attachments').upload(path, file, { contentType: file.type });
      if (!error) {
        const { data: { publicUrl } } = supabase.storage.from('attachments').getPublicUrl(path);
        setAttachments(prev => [...prev, { url: publicUrl, name: file.name, type: file.type }]);
      }
    }
    e.target.value = '';
  };

  const removeAttachment = (idx) => setAttachments(prev => prev.filter((_, i) => i !== idx));

  const insertEmoji = (emoji) => {
    setText(prev => prev + emoji);
    setShowEmoji(false);
    textareaRef.current.focus();
  };

  const send = async () => {
    const content = text.trim();
    if (!content && attachments.length === 0) return;
    setSending(true);
    broadcastTyping(false);
    clearTimeout(typingTimerRef.current);

    const { data, error } = await supabase.from('chat_messages').insert({
      channel_id:   channelId,
      workspace_id: workspaceId,
      user_id:      user.id,
      content:      content || '📎',
      thread_id:    threadId,
      attachments,
    }).select().single();

    if (!error && data) {
      setText('');
      setAttachments([]);
      if (textareaRef.current) textareaRef.current.style.height = 'auto';
      onSent?.(data);
      // @mention notifications
      if (content && onNotify) onNotify(content, `#${channelName}`, null);
    }
    setSending(false);
  };

  const myAvatar = member?.settings?.avatar || null;
  const myColor  = member?.settings?.avatarColor || '#3b82f6';

  return (
    <div className="chat-composer-wrap">
      {attachments.length > 0 && (
        <div className="composer-attachments">
          {attachments.map((att, i) => (
            <div key={i} className="composer-att-preview">
              {att.type.startsWith('image/') ? (
                <img src={att.url} alt={att.name} className="composer-att-img" />
              ) : (
                <div className="composer-att-img" style={{ display:'flex',alignItems:'center',justifyContent:'center',background:'var(--surface2)',fontSize:11,color:'var(--text3)' }}>
                  PDF
                </div>
              )}
              <button className="composer-att-remove" onClick={() => removeAttachment(i)}>×</button>
            </div>
          ))}
        </div>
      )}
      <div className="chat-composer" style={{ position: 'relative' }}>
        {showMention && mentionMatches.length > 0 && (
          <div className="chat-mention-dd">
            {mentionMatches.map((m) => (
              <div key={m.user_id} className="chat-mention-item" onMouseDown={() => insertMention(m)}>
                <Avatar name={m.full_name} color={m.settings?.avatarColor || '#3b82f6'} src={m.settings?.avatar} size={24} />
                <div>
                  <div style={{ fontWeight: 600, fontSize: 13 }}>{m.full_name}</div>
                  <div style={{ fontSize: 11, color: 'var(--text3)' }}>{m.role}</div>
                </div>
              </div>
            ))}
          </div>
        )}
        {showEmoji && (
          <div className="emoji-picker" ref={emojiRef}>
            {EMOJI_LIST.map((e) => (
              <button key={e} className="emoji-btn" onMouseDown={() => insertEmoji(e)}>{e}</button>
            ))}
          </div>
        )}
        <textarea
          ref={textareaRef}
          className="composer-textarea"
          placeholder={placeholder}
          value={text}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          rows={1}
          disabled={sending}
        />
        <div className="composer-actions">
          <button className="composer-action-btn" title="Add attachment" onClick={() => fileRef.current.click()}>
            <Paperclip />
          </button>
          <button className="composer-action-btn" title="Emoji" onClick={() => setShowEmoji(s => !s)}>
            <IconSmile size={15} />
          </button>
          <button className="composer-action-btn" title="Mention" onClick={() => { setText(t => t + '@'); textareaRef.current.focus(); }}>
            <IconAtSign size={15} />
          </button>
          <button className="composer-send" onClick={send} disabled={sending || (!text.trim() && attachments.length === 0)}>
            <Send />
          </button>
        </div>
      </div>
      <input ref={fileRef} type="file" accept="image/*,application/pdf" multiple style={{ display: 'none' }} onChange={handleFileChange} />
    </div>
  );
}
