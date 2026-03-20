'use client';

import { useState } from 'react';
import Card from '@/components/Card';

export default function Column({ col, tickets, onCardClick, onAddCard, onDragStart, onDrop, members }) {
  const [over, setOver] = useState(false);

  return (
    <div
      className={`column${over ? ' over' : ''}`}
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={() => { setOver(false); onDrop(col.id); }}
    >
      <div className="col-hd">
        <div className="col-dot" style={{ background: col.color }} />
        <span className="col-label">{col.label}</span>
        <span className="col-count">{tickets.length}</span>
      </div>
      <div className="cards-list">
        {tickets.length === 0 && <div className="col-empty">Drop cards here</div>}
        {tickets.map((t) => (
          <Card
            key={t.id}
            ticket={t}
            members={members}
            onClick={() => onCardClick(t)}
            onDragStart={() => onDragStart(t.id)}
          />
        ))}
      </div>
      <button className="add-btn" onClick={onAddCard}>+ Add card</button>
    </div>
  );
}
