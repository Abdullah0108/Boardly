'use client';

import { isOD, fmtD } from '@/lib/constants';
import Avatar from '@/components/Avatar';
import { Msg, Cal } from '@/components/icons';

export default function Card({ ticket, onClick, onDragStart, members }) {
  const who = members.find((m) => m.user_id === ticket.assignee);
  const od  = isOD(ticket.dueDate, ticket.status);

  return (
    <div
      className={`card${od ? ' od' : ''}`}
      onClick={onClick}
      draggable
      onDragStart={onDragStart}
    >
      <div className="card-top">
        <span className={`pbadge p${ticket.priority[0]}`}>{ticket.priority}</span>
      </div>
      <div className="card-title">{ticket.title}</div>
      <div className="card-foot">
        {who && (
          <div className="card-who">
            <Avatar name={who.full_name} color="#3b82f6" size={20} />
            <span className="card-who-name">{who.full_name?.split(' ')[0]}</span>
          </div>
        )}
        {ticket.comments.length > 0 && (
          <div className="card-meta"><Msg />&nbsp;{ticket.comments.length}</div>
        )}
        {ticket.dueDate && (
          <div className={`card-meta${od ? ' od' : ''}`} style={{ marginLeft: 'auto' }}>
            <Cal />&nbsp;{fmtD(ticket.dueDate)}{od ? ' !' : ''}
          </div>
        )}
      </div>
    </div>
  );
}
