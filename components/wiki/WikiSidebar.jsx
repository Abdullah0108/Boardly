'use client';

import { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import {
  IconBook, IconPlus2, IconChevronRight, IconChevronDown2,
  IconStar, IconStarFilled, IconArchive, IconMoreHoriz, IconEye,
} from '@/components/icons';
import WikiPageIcon from './WikiPageIcon';

/* ─── Single page row (recursive) ─── */
function PageNode({ page, allPages, activePageId, onSelect, depth = 0, favorites, onToggleFav, onArchive, onDelete, onNewChild }) {
  const children = allPages.filter(p => p.parent_id === page.id && !p.is_archived);
  const isActive = activePageId === page.id;
  const isFav = favorites.has(page.id);
  const [expanded, setExpanded] = useState(depth === 0);
  const [hovering, setHovering] = useState(false);
  const [showMenu, setShowMenu] = useState(false);

  return (
    <div>
      <div
        className={`wiki-nav-row${isActive ? ' active' : ''}`}
        style={{ paddingLeft: 12 + depth * 14 }}
        onMouseEnter={() => setHovering(true)}
        onMouseLeave={() => { setHovering(false); setShowMenu(false); }}
      >
        {/* Expand toggle */}
        <button
          className="wiki-nav-expand"
          onClick={() => setExpanded(v => !v)}
          style={{ visibility: children.length > 0 ? 'visible' : 'hidden' }}
        >
          {expanded ? <IconChevronDown2 size={10} /> : <IconChevronRight size={10} />}
        </button>

        {/* Icon + title */}
        <button className="wiki-nav-label" onClick={() => onSelect(page)}>
          <span className="wiki-nav-icon"><WikiPageIcon icon={page.icon} size={14} /></span>
          <span className="wiki-nav-title">{page.title || 'Untitled'}</span>
        </button>

        {/* Hover actions */}
        {hovering && (
          <div className="wiki-nav-actions">
            <button
              className="wiki-nav-act"
              title={isFav ? 'Remove from favorites' : 'Add to favorites'}
              onClick={() => onToggleFav(page)}
            >
              {isFav ? <IconStarFilled size={11} style={{ color: '#f59e0b' }} /> : <IconStar size={11} />}
            </button>
            <button className="wiki-nav-act" title="New sub-page" onClick={() => onNewChild(page.id)}>
              <IconPlus2 size={11} />
            </button>
            <button
              className="wiki-nav-act"
              title="More"
              onClick={() => setShowMenu(v => !v)}
            >
              <IconMoreHoriz size={11} />
            </button>
          </div>
        )}

        {showMenu && (
          <>
            <div className="wiki-ctx-backdrop" onClick={() => setShowMenu(false)} />
            <div className="wiki-ctx-menu">
              <button onClick={() => { onArchive(page); setShowMenu(false); }}>
                <IconArchive size={11} /> Archive page
              </button>
              <button className="danger" onClick={() => { setShowMenu(false); onDelete(page); }}>
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>
                </svg> Delete permanently
              </button>
            </div>
          </>
        )}
      </div>

      {expanded && children.map(child => (
        <PageNode
          key={child.id}
          page={child}
          allPages={allPages}
          activePageId={activePageId}
          onSelect={onSelect}
          depth={depth + 1}
          favorites={favorites}
          onToggleFav={onToggleFav}
          onArchive={onArchive}
          onDelete={onDelete}
          onNewChild={onNewChild}
        />
      ))}
    </div>
  );
}

/* ─── Main WikiSidebar ─── */
export default function WikiSidebar({
  pages,
  activePageId,
  onSelectPage,
  onNewPage,
  onArchivePage,
  onDeletePage,
  userId,
  workspaceId,
  onGoHome,
}) {
  const [favorites, setFavorites] = useState(new Set());
  const [recentIds, setRecentIds] = useState([]);

  // Load favorites
  useEffect(() => {
    if (!userId || !workspaceId) return;
    supabase
      .from('wiki_favorites')
      .select('page_id')
      .eq('user_id', userId)
      .eq('workspace_id', workspaceId)
      .then(({ data }) => {
        if (data) setFavorites(new Set(data.map(r => r.page_id)));
      });
  }, [userId, workspaceId]);

  // Load recent
  useEffect(() => {
    if (!userId || !workspaceId) return;
    supabase
      .from('wiki_recent')
      .select('page_id, viewed_at')
      .eq('user_id', userId)
      .eq('workspace_id', workspaceId)
      .order('viewed_at', { ascending: false })
      .limit(8)
      .then(({ data }) => {
        if (data) setRecentIds(data.map(r => r.page_id));
      });
  }, [userId, workspaceId, activePageId]);

  const toggleFav = async (page) => {
    const isFav = favorites.has(page.id);
    if (isFav) {
      await supabase.from('wiki_favorites').delete()
        .eq('page_id', page.id).eq('user_id', userId);
      setFavorites(prev => { const s = new Set(prev); s.delete(page.id); return s; });
    } else {
      await supabase.from('wiki_favorites').insert({
        page_id: page.id, user_id: userId, workspace_id: workspaceId,
      });
      setFavorites(prev => new Set([...prev, page.id]));
    }
  };

  const rootPages = pages.filter(p => !p.parent_id && !p.is_archived);
  const favPages = pages.filter(p => favorites.has(p.id) && !p.is_archived);
  const recentPages = recentIds
    .map(id => pages.find(p => p.id === id))
    .filter(Boolean)
    .filter(p => !p.is_archived);

  return (
    <div className="wiki-sidebar">
      <div className="wiki-sidebar-hd">
        <button className="wiki-sidebar-home" onClick={onGoHome}>
          <IconBook size={13} /> Wiki
        </button>
        <button className="wiki-sidebar-new" title="New page" onClick={() => onNewPage(null)}>
          <IconPlus2 size={13} />
        </button>
      </div>

      {/* Favorites */}
      {favPages.length > 0 && (
        <div className="wiki-nav-section">
          <div className="wiki-nav-sec-label">
            <IconStarFilled size={10} style={{ color: '#f59e0b' }} /> Favorites
          </div>
          {favPages.map(p => (
            <button
              key={p.id}
              className={`wiki-nav-fav-row${activePageId === p.id ? ' active' : ''}`}
              onClick={() => onSelectPage(p)}
            >
              <WikiPageIcon icon={p.icon} size={13} />
              <span className="wiki-nav-title">{p.title || 'Untitled'}</span>
            </button>
          ))}
        </div>
      )}

      {/* Recent */}
      {recentPages.length > 0 && (
        <div className="wiki-nav-section">
          <div className="wiki-nav-sec-label">
            <IconEye size={10} /> Recent
          </div>
          {recentPages.slice(0, 5).map(p => (
            <button
              key={p.id}
              className={`wiki-nav-fav-row${activePageId === p.id ? ' active' : ''}`}
              onClick={() => onSelectPage(p)}
            >
              <WikiPageIcon icon={p.icon} size={13} />
              <span className="wiki-nav-title">{p.title || 'Untitled'}</span>
            </button>
          ))}
        </div>
      )}

      {/* Page tree */}
      <div className="wiki-nav-section">
        <div className="wiki-nav-sec-label">Pages</div>
        {rootPages.length === 0 && (
          <div className="wiki-nav-empty">No pages yet</div>
        )}
        {rootPages.map(p => (
          <PageNode
            key={p.id}
            page={p}
            allPages={pages}
            activePageId={activePageId}
            onSelect={onSelectPage}
            favorites={favorites}
            onToggleFav={toggleFav}
            onArchive={onArchivePage}
            onDelete={onDeletePage}
            onNewChild={onNewPage}
          />
        ))}
      </div>
    </div>
  );
}
