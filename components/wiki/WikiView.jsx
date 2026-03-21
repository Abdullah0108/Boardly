'use client';

import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import WikiSidebar from './WikiSidebar';
import WikiHome from './WikiHome';
import WikiPage from './WikiPage';
import TemplatePicker, { WIKI_TEMPLATES } from './TemplatePicker';
import WikiSearch from './WikiSearch';
import { newBlock } from './WikiEditor';
import { SearchI } from '@/components/icons';

function uid() {
  return (crypto.randomUUID?.() || Math.random().toString(36).slice(2) + Date.now().toString(36));
}

/* ─── In-app confirm modal (replaces browser confirm()) ─── */
function ConfirmModal({ title, message, confirmLabel = 'Delete', onConfirm, onCancel }) {
  return (
    <div className="wiki-confirm-overlay" onClick={e => e.target === e.currentTarget && onCancel()}>
      <div className="wiki-confirm-box">
        <div className="wiki-confirm-box-icon">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>
            <path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>
          </svg>
        </div>
        <h3>{title}</h3>
        <p>{message}</p>
        <div className="wiki-confirm-acts">
          <button className="wiki-confirm-cancel" onClick={onCancel}>Cancel</button>
          <button className="wiki-confirm-danger" onClick={onConfirm}>{confirmLabel}</button>
        </div>
      </div>
    </div>
  );
}

export default function WikiView({ workspace, user, member, allMembers, tickets }) {
  const [pages, setPages] = useState([]);
  const [activePage, setActivePage] = useState(null); // null = home
  const [loading, setLoading] = useState(true);
  const [showTemplates, setShowTemplates] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [pendingParentId, setPendingParentId] = useState(null);
  const [confirmModal, setConfirmModal] = useState(null); // { title, message, onConfirm }

  const wsId = workspace?.id;

  /* ── Load pages ── */
  const loadPages = useCallback(async () => {
    if (!wsId || !user?.id) return;
    const { data } = await supabase
      .from('wiki_pages')
      .select('id, title, icon, parent_id, visibility, is_archived, created_by, updated_by, created_at, updated_at, content_text, workspace_id')
      .eq('workspace_id', wsId)
      .order('sort_order', { ascending: true });
    if (data) setPages(data);
    setLoading(false);
  }, [wsId, user?.id]);

  useEffect(() => { loadPages(); }, [loadPages]);

  /* ── Real-time: page inserts/updates ── */
  useEffect(() => {
    if (!wsId) return;
    const ch = supabase
      .channel(`wiki_pages:${wsId}`)
      .on('postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'wiki_pages', filter: `workspace_id=eq.${wsId}` },
        (payload) => setPages(prev => prev.some(p => p.id === payload.new.id) ? prev : [...prev, payload.new])
      )
      .on('postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'wiki_pages', filter: `workspace_id=eq.${wsId}` },
        (payload) => setPages(prev => prev.map(p => p.id === payload.new.id ? { ...p, ...payload.new } : p))
      )
      .on('postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'wiki_pages', filter: `workspace_id=eq.${wsId}` },
        (payload) => setPages(prev => prev.filter(p => p.id !== payload.old.id))
      )
      .subscribe();
    return () => supabase.removeChannel(ch);
  }, [wsId]);

  /* ── Create new page ── */
  const createPage = async (parentId = null, template = null) => {
    const blocks = template?.blocks
      ? template.blocks.map(b => ({ ...b, id: uid() }))
      : [newBlock('paragraph')];
    const { data } = await supabase.from('wiki_pages').insert({
      workspace_id: wsId,
      parent_id: parentId || null,
      title: template ? template.name : 'Untitled',
      icon: template?.pageIcon || 'doc',
      content: { blocks },
      content_text: blocks.map(b => b.html?.replace(/<[^>]*>/g, '') || '').join(' '),
      created_by: user.id,
      updated_by: user.id,
      visibility: 'workspace',
    }).select().single();
    if (data) {
      setPages(prev => [...prev, data]);
      // Load full content for editing
      const { data: full } = await supabase.from('wiki_pages').select('*').eq('id', data.id).single();
      setActivePage(full || data);
    }
  };

  const handleNewPage = (parentId) => {
    setPendingParentId(parentId);
    setShowTemplates(true);
  };

  const handleTemplateSelect = (tpl) => {
    createPage(pendingParentId, tpl);
    setPendingParentId(null);
  };

  /* ── Select page (load full content) ── */
  const selectPage = async (pageStub) => {
    const { data } = await supabase.from('wiki_pages').select('*').eq('id', pageStub.id).single();
    setActivePage(data || pageStub);
  };

  /* ── Archive page ── */
  const archivePage = async (page) => {
    await supabase.from('wiki_pages').update({ is_archived: true }).eq('id', page.id);
    setPages(prev => prev.map(p => p.id === page.id ? { ...p, is_archived: true } : p));
    if (activePage?.id === page.id) setActivePage(null);
  };

  /* ── Delete page permanently ── */
  const deletePage = (page) => {
    setConfirmModal({
      title: 'Delete page permanently?',
      message: `"${page.title || 'Untitled'}" will be removed forever. This cannot be undone.`,
      confirmLabel: 'Delete',
      onConfirm: async () => {
        setConfirmModal(null);
        await supabase.from('wiki_pages').delete().eq('id', page.id);
        setPages(prev => prev.filter(p => p.id !== page.id));
        if (activePage?.id === page.id) setActivePage(null);
      },
    });
  };

  /* ── Update page in list (from WikiPage saves) ── */
  const handlePageUpdated = (updated) => {
    setPages(prev => prev.map(p => p.id === updated.id ? { ...p, ...updated } : p));
    if (activePage?.id === updated.id) {
      setActivePage(prev => ({ ...prev, ...updated }));
    }
  };

  // Keyboard shortcut for search
  useEffect(() => {
    const handler = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setShowSearch(true);
      }
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, []);

  if (loading) {
    return (
      <div className="wiki-loading">
        <div className="spinner" /> Loading wiki…
      </div>
    );
  }

  return (
    <div className="wiki-layout">
      {/* Left sidebar */}
      <WikiSidebar
        pages={pages}
        activePageId={activePage?.id}
        onSelectPage={selectPage}
        onNewPage={handleNewPage}
        onArchivePage={archivePage}
        onDeletePage={deletePage}
        userId={user?.id}
        workspaceId={wsId}
        onGoHome={() => setActivePage(null)}
      />

      {/* Main content */}
      <div className="wiki-main">
        {/* Search icon — minimal, top-right */}
        <div className="wiki-topbar">
          <button
            className="wiki-search-btn"
            onClick={() => setShowSearch(true)}
            title="Search pages (⌘K)"
          >
            <SearchI size={16} />
          </button>
        </div>

        {activePage ? (
          <WikiPage
            key={activePage?.id}
            page={activePage}
            allPages={pages}
            workspace={workspace}
            currentUserId={user?.id}
            allMembers={allMembers}
            tickets={tickets}
            onPageUpdated={handlePageUpdated}
            onArchive={archivePage}
            onNewChild={handleNewPage}
            onGoHome={() => setActivePage(null)}
          />
        ) : (
          <WikiHome
            workspace={workspace}
            user={user}
            pages={pages}
            onNewPage={handleNewPage}
            onSelectPage={selectPage}
            onOpenTemplates={() => { setPendingParentId(null); setShowTemplates(true); }}
          />
        )}
      </div>

      {/* Modals */}
      {showTemplates && (
        <TemplatePicker
          onSelect={handleTemplateSelect}
          onClose={() => { setShowTemplates(false); setPendingParentId(null); }}
        />
      )}

      {showSearch && (
        <WikiSearch
          workspaceId={wsId}
          pages={pages}
          onSelectPage={(page) => { selectPage(page); setShowSearch(false); }}
          onClose={() => setShowSearch(false)}
        />
      )}

      {confirmModal && (
        <ConfirmModal
          title={confirmModal.title}
          message={confirmModal.message}
          confirmLabel={confirmModal.confirmLabel}
          onConfirm={confirmModal.onConfirm}
          onCancel={() => setConfirmModal(null)}
        />
      )}
    </div>
  );
}
