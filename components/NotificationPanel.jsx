'use client';

import { useRef, useEffect } from 'react';
import Avatar from '@/components/Avatar';
import { Bell, X, Check } from '@/components/icons';

export default function NotificationPanel({ notifications, onMarkRead, onMarkAllRead, onClose, onClickNotif }) {
  const ref = useRef(null);

  useEffect(() => {
    const handler = (e) => {
      if (ref.current && !ref.current.contains(e.target)) onClose();
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [onClose]);

  const unread = notifications.filter((n) => !n.is_read).length;

  const fmtTime = (d) => {
    const diff = Date.now() - new Date(d).getTime();
    if (diff < 60000)  return 'just now';
    if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
    if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`;
    return new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  };

  return (
    <div className="notif-panel" ref={ref}>
      <div className="notif-hd">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Bell size={14} />
          <span style={{ fontSize: 13, fontWeight: 700 }}>Notifications</span>
          {unread > 0 && <span className="notif-count">{unread}</span>}
        </div>
        <div style={{ display: 'flex', gap: 4 }}>
          {unread > 0 && (
            <button className="ibtn" title="Mark all read" onClick={onMarkAllRead} style={{ fontSize: 11, padding: '4px 8px' }}>
              <Check /> All read
            </button>
          )}
          <button className="ibtn" onClick={onClose}><X /></button>
        </div>
      </div>

      <div className="notif-list">
        {notifications.length === 0 ? (
          <div style={{ padding: '28px 16px', textAlign: 'center', color: 'var(--text3)', fontSize: 13 }}>
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 8, color: 'var(--text3)' }}><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" /><path d="M13.73 21a2 2 0 0 1-3.46 0" /></svg></div>
            No notifications yet
          </div>
        ) : (
          notifications.map((n) => (
            <button
              key={n.id}
              className={`notif-item${n.is_read ? '' : ' unread'}`}
              onClick={() => { onClickNotif(n); onMarkRead(n.id); }}
            >
              <div className="notif-dot" style={{ opacity: n.is_read ? 0 : 1 }} />
              <Avatar name={n.from_name || '?'} color="#3b82f6" src={n.from_avatar || null} size={32} />
              <div className="notif-body">
                <div className="notif-msg">{n.message}</div>
                <div className="notif-time">{fmtTime(n.created_at)}</div>
              </div>
            </button>
          ))
        )}
      </div>
    </div>
  );
}
