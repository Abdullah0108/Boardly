'use client';

import { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { IconBook, IconPlus2, IconStar, IconEye, IconTemplate, IconStarFilled } from '@/components/icons';
import WikiPageIcon from './WikiPageIcon';

function fmtDate(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  const now = new Date();
  const diff = now - d;
  if (diff < 60000) return 'just now';
  if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
  if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`;
  if (diff < 604800000) return `${Math.floor(diff / 86400000)}d ago`;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function PageCard({ page, onClick }) {
  return (
    <div className="wiki-home-card" onClick={() => onClick(page)}>
      <div className="wiki-home-card-icon"><WikiPageIcon icon={page.icon} size={20} /></div>
      <div className="wiki-home-card-info">
        <div className="wiki-home-card-title">{page.title || 'Untitled'}</div>
        <div className="wiki-home-card-meta">Updated {fmtDate(page.updated_at)}</div>
      </div>
    </div>
  );
}

export default function WikiHome({ workspace, user, pages, onNewPage, onSelectPage, onOpenTemplates }) {
  const [recentPages, setRecentPages] = useState([]);
  const [favPages, setFavPages] = useState([]);
  const wsId = workspace?.id;

  useEffect(() => {
    if (!user?.id || !wsId) return;
    // Recent views
    supabase
      .from('wiki_recent')
      .select('page_id, viewed_at')
      .eq('user_id', user.id)
      .eq('workspace_id', wsId)
      .order('viewed_at', { ascending: false })
      .limit(6)
      .then(({ data }) => {
        if (!data) return;
        const ids = data.map(r => r.page_id);
        const found = ids.map(id => pages.find(p => p.id === id)).filter(Boolean).filter(p => !p.is_archived);
        setRecentPages(found);
      });

    // Favorites
    supabase
      .from('wiki_favorites')
      .select('page_id')
      .eq('user_id', user.id)
      .eq('workspace_id', wsId)
      .then(({ data }) => {
        if (!data) return;
        const ids = new Set(data.map(r => r.page_id));
        setFavPages(pages.filter(p => ids.has(p.id) && !p.is_archived));
      });
  }, [user?.id, wsId, pages]);

  const totalPages = pages.filter(p => !p.is_archived).length;

  return (
    <div className="wiki-home">
      {/* Hero */}
      <div className="wiki-home-hero">
        <div className="wiki-home-hero-icon"><WikiPageIcon icon="handbook" size={48} /></div>
        <div className="wiki-home-hero-text">
          <h1>{workspace?.name} Wiki</h1>
          <p>Your team's knowledge base — docs, guides, and decisions all in one place.</p>
        </div>
      </div>

      {/* Quick actions */}
      <div className="wiki-home-actions">
        <button className="wiki-home-action-btn primary" onClick={() => onNewPage(null)}>
          <IconPlus2 size={14} /> New Page
        </button>
        <button className="wiki-home-action-btn" onClick={onOpenTemplates}>
          <IconTemplate size={14} /> From Template
        </button>
      </div>

      {/* Stats row */}
      <div className="wiki-home-stats">
        <div className="wiki-home-stat">
          <span className="wiki-home-stat-num">{totalPages}</span>
          <span className="wiki-home-stat-label">Pages</span>
        </div>
        <div className="wiki-home-stat">
          <span className="wiki-home-stat-num">{favPages.length}</span>
          <span className="wiki-home-stat-label">Favorites</span>
        </div>
      </div>

      {/* Favorites */}
      {favPages.length > 0 && (
        <section className="wiki-home-section">
          <div className="wiki-home-sec-hd">
            <IconStarFilled size={13} style={{ color: '#f59e0b' }} />
            <span>Favorites</span>
          </div>
          <div className="wiki-home-grid">
            {favPages.map(p => (
              <PageCard key={p.id} page={p} onClick={onSelectPage} />
            ))}
          </div>
        </section>
      )}

      {/* Recent */}
      {recentPages.length > 0 && (
        <section className="wiki-home-section">
          <div className="wiki-home-sec-hd">
            <IconEye size={13} />
            <span>Recently Viewed</span>
          </div>
          <div className="wiki-home-grid">
            {recentPages.map(p => (
              <PageCard key={p.id} page={p} onClick={onSelectPage} />
            ))}
          </div>
        </section>
      )}

      {/* All pages */}
      {pages.filter(p => !p.is_archived).length > 0 ? (
        <section className="wiki-home-section">
          <div className="wiki-home-sec-hd">
            <IconBook size={13} />
            <span>All Pages</span>
          </div>
          <div className="wiki-home-list">
            {pages
              .filter(p => !p.is_archived && !p.parent_id)
              .map(p => (
                <div key={p.id} className="wiki-home-list-row" onClick={() => onSelectPage(p)}>
                  <span className="wiki-home-list-icon"><WikiPageIcon icon={p.icon} size={15} /></span>
                  <span className="wiki-home-list-title">{p.title || 'Untitled'}</span>
                  <span className="wiki-home-list-date">{fmtDate(p.updated_at)}</span>
                </div>
              ))}
          </div>
        </section>
      ) : (
        <div className="wiki-home-empty">
          <div style={{ marginBottom: 12 }}><WikiPageIcon icon="doc" size={48} /></div>
          <div className="wiki-home-empty-title">No pages yet</div>
          <div className="wiki-home-empty-sub">Create your first page to start building your team's knowledge base.</div>
          <button className="btn btn-primary" style={{ marginTop: 16 }} onClick={() => onNewPage(null)}>
            <IconPlus2 size={13} /> Create first page
          </button>
        </div>
      )}
    </div>
  );
}
