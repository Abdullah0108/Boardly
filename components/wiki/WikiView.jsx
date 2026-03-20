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

export default function WikiView({ workspace, user, member, allMembers, tickets }) {
  const [pages, setPages] = useState([]);
  const [activePage, setActivePage] = useState(null); // null = home
  const [loading, setLoading] = useState(true);
  const [showTemplates, setShowTemplates] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [pendingParentId, setPendingParentId] = useState(null);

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
      icon: template?.icon || '📄',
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
        userId={user?.id}
        workspaceId={wsId}
        onGoHome={() => setActivePage(null)}
      />

      {/* Main content */}
      <div className="wiki-main">
        {/* Search bar in topbar */}
        <div className="wiki-topbar">
          <button
            className="wiki-search-btn"
            onClick={() => setShowSearch(true)}
          >
            <SearchI />
            <span>Search pages…</span>
            <kbd>⌘K</kbd>
          </button>
        </div>

        {activePage ? (
          <WikiPage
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
    </div>
  );
}
