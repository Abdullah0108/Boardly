'use client';

import { useState, useEffect, useRef } from 'react';
import { supabase } from '@/lib/supabase';
import Avatar from '@/components/Avatar';
import { X, Send, IconComment } from '@/components/icons';

function fmtDate(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  const now = new Date();
  const diff = now - d;
  if (diff < 60000) return 'just now';
  if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
  if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function CommentItem({ comment, member, currentUserId, onDelete, onResolve, allMembers }) {
  const isOwn = comment.user_id === currentUserId;
  const commenter = allMembers?.find(m => m.user_id === comment.user_id);

  return (
    <div className={`wiki-comment${comment.is_resolved ? ' resolved' : ''}`}>
      <Avatar
        name={commenter?.full_name || '?'}
        color={commenter?.settings?.avatarColor || '#3b82f6'}
        src={commenter?.settings?.avatar}
        size={28}
      />
      <div className="wiki-comment-body">
        <div className="wiki-comment-meta">
          <span className="wiki-comment-name">{commenter?.full_name || 'Unknown'}</span>
          <span className="wiki-comment-time">{fmtDate(comment.created_at)}</span>
          {comment.is_resolved && <span className="wiki-comment-resolved-tag">Resolved</span>}
        </div>
        <div className="wiki-comment-text">{comment.content}</div>
        <div className="wiki-comment-actions">
          {!comment.is_resolved && (
            <button className="wiki-comment-act" onClick={() => onResolve(comment)}>
              Resolve
            </button>
          )}
          {isOwn && (
            <button className="wiki-comment-act danger" onClick={() => onDelete(comment)}>
              Delete
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export default function CommentsPanel({ page, currentUserId, allMembers, onClose }) {
  const [comments, setComments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [showResolved, setShowResolved] = useState(false);
  const inputRef = useRef(null);

  useEffect(() => {
    if (!page?.id) return;
    setLoading(true);
    supabase
      .from('wiki_comments')
      .select('*')
      .eq('page_id', page.id)
      .order('created_at', { ascending: true })
      .then(({ data }) => {
        setComments(data ?? []);
        setLoading(false);
      });

    // Real-time
    const ch = supabase
      .channel(`wiki_comments:${page.id}`)
      .on('postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'wiki_comments', filter: `page_id=eq.${page.id}` },
        (payload) => setComments(prev => [...prev, payload.new])
      )
      .on('postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'wiki_comments', filter: `page_id=eq.${page.id}` },
        (payload) => setComments(prev => prev.map(c => c.id === payload.new.id ? payload.new : c))
      )
      .on('postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'wiki_comments', filter: `page_id=eq.${page.id}` },
        (payload) => setComments(prev => prev.filter(c => c.id !== payload.old.id))
      )
      .subscribe();
    return () => supabase.removeChannel(ch);
  }, [page?.id]);

  const submit = async () => {
    if (!text.trim() || submitting) return;
    setSubmitting(true);
    const member = allMembers?.find(m => m.user_id === currentUserId);
    const { data } = await supabase.from('wiki_comments').insert({
      page_id: page.id,
      workspace_id: page.workspace_id,
      user_id: currentUserId,
      content: text.trim(),
    }).select().single();
    if (data) setComments(prev => [...prev, data]);
    setText('');
    setSubmitting(false);
    setTimeout(() => inputRef.current?.focus(), 50);
  };

  const deleteComment = async (comment) => {
    await supabase.from('wiki_comments').delete().eq('id', comment.id);
    setComments(prev => prev.filter(c => c.id !== comment.id));
  };

  const resolveComment = async (comment) => {
    await supabase.from('wiki_comments').update({ is_resolved: true }).eq('id', comment.id);
    setComments(prev => prev.map(c => c.id === comment.id ? { ...c, is_resolved: true } : c));
  };

  const visible = comments.filter(c => showResolved ? true : !c.is_resolved);
  const resolvedCount = comments.filter(c => c.is_resolved).length;

  return (
    <div className="wiki-comments-panel">
      <div className="wiki-comments-hd">
        <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
          <IconComment size={14} />
          <span style={{ fontWeight: 600, fontSize: 13 }}>Comments</span>
          {comments.length > 0 && (
            <span className="wiki-comments-count">{comments.filter(c => !c.is_resolved).length}</span>
          )}
        </div>
        <button className="ibtn" onClick={onClose}><X /></button>
      </div>

      {resolvedCount > 0 && (
        <div className="wiki-comments-toggle">
          <button
            className="wiki-comments-show-resolved"
            onClick={() => setShowResolved(v => !v)}
          >
            {showResolved ? 'Hide' : `Show ${resolvedCount} resolved`}
          </button>
        </div>
      )}

      <div className="wiki-comments-list">
        {loading && <div className="wiki-comments-loading">Loading…</div>}
        {!loading && visible.length === 0 && (
          <div className="wiki-comments-empty">
            <IconComment size={28} style={{ opacity: 0.3 }} />
            <div>No comments yet</div>
            <div style={{ fontSize: 11, color: 'var(--text3)' }}>Be the first to leave a comment</div>
          </div>
        )}
        {visible.map(c => (
          <CommentItem
            key={c.id}
            comment={c}
            currentUserId={currentUserId}
            allMembers={allMembers}
            onDelete={deleteComment}
            onResolve={resolveComment}
          />
        ))}
      </div>

      {/* Composer */}
      <div className="wiki-comments-composer">
        <Avatar
          name={allMembers?.find(m => m.user_id === currentUserId)?.full_name || '?'}
          color={allMembers?.find(m => m.user_id === currentUserId)?.settings?.avatarColor || '#3b82f6'}
          size={26}
        />
        <div className="wiki-comments-input-wrap">
          <textarea
            ref={inputRef}
            className="wiki-comments-input"
            placeholder="Add a comment…"
            value={text}
            onChange={e => setText(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) submit();
            }}
            rows={1}
          />
          <button
            className="wiki-comments-send"
            onClick={submit}
            disabled={!text.trim() || submitting}
          >
            <Send />
          </button>
        </div>
      </div>
    </div>
  );
}
