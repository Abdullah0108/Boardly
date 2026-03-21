'use client';

import { useState, useEffect, useRef } from 'react';
import { supabase } from '@/lib/supabase';
import { X, SearchI } from '@/components/icons';
import WikiPageIcon from './WikiPageIcon';

function highlight(text, query) {
  if (!query || !text) return text;
  const idx = text.toLowerCase().indexOf(query.toLowerCase());
  if (idx === -1) return text;
  return (
    <>
      {text.slice(0, idx)}
      <mark className="wiki-search-hl">{text.slice(idx, idx + query.length)}</mark>
      {text.slice(idx + query.length)}
    </>
  );
}

function extractSnippet(page, query) {
  if (!query) return '';
  // Try to find the query in content_text
  const text = page.content_text || '';
  const idx = text.toLowerCase().indexOf(query.toLowerCase());
  if (idx === -1) return text.slice(0, 120) + (text.length > 120 ? '…' : '');
  const start = Math.max(0, idx - 40);
  const end = Math.min(text.length, idx + query.length + 80);
  return (start > 0 ? '…' : '') + text.slice(start, end) + (end < text.length ? '…' : '');
}

export default function WikiSearch({ workspaceId, pages, onSelectPage, onClose }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef(null);
  const debounce = useRef(null);

  useEffect(() => { inputRef.current?.focus(); }, []);

  useEffect(() => {
    if (!query.trim()) {
      // Show all pages when empty
      setResults(pages.filter(p => !p.is_archived).slice(0, 12));
      return;
    }
    clearTimeout(debounce.current);
    debounce.current = setTimeout(async () => {
      setLoading(true);
      // Client-side search first
      const q = query.toLowerCase();
      const matched = pages.filter(p =>
        !p.is_archived && (
          p.title?.toLowerCase().includes(q) ||
          p.content_text?.toLowerCase().includes(q)
        )
      );
      setResults(matched.slice(0, 15));
      setLoading(false);
    }, 200);
  }, [query, pages]);

  const handleKey = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActiveIdx(i => Math.min(i + 1, results.length - 1)); }
    if (e.key === 'ArrowUp')   { e.preventDefault(); setActiveIdx(i => Math.max(i - 1, 0)); }
    if (e.key === 'Enter' && results[activeIdx]) { onSelectPage(results[activeIdx]); onClose(); }
    if (e.key === 'Escape') onClose();
  };

  return (
    <div className="overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="wiki-search-modal">
        <div className="wiki-search-bar">
          <SearchI />
          <input
            ref={inputRef}
            className="wiki-search-input"
            placeholder="Search pages…"
            value={query}
            onChange={e => { setQuery(e.target.value); setActiveIdx(0); }}
            onKeyDown={handleKey}
          />
          {query && (
            <button className="ibtn" onClick={() => setQuery('')}><X /></button>
          )}
        </div>

        <div className="wiki-search-results">
          {loading && <div className="wiki-search-loading">Searching…</div>}
          {!loading && results.length === 0 && query && (
            <div className="wiki-search-empty">
              <strong>No results for "{query}"</strong>
              Try a different keyword or browse pages below.
            </div>
          )}
          {!loading && results.length === 0 && !query && (
            <div className="wiki-search-empty">
              <strong>Search your wiki</strong>
              Type to find pages by title or content.
            </div>
          )}
          {results.length > 0 && (
            <div className="wiki-search-group-label">
              {query ? `${results.length} result${results.length !== 1 ? 's' : ''}` : 'All pages'}
            </div>
          )}
          {results.map((page, i) => {
            const snippet = extractSnippet(page, query);
            return (
              <div
                key={page.id}
                className={`wiki-search-result${i === activeIdx ? ' active' : ''}`}
                onClick={() => { onSelectPage(page); onClose(); }}
                onMouseEnter={() => setActiveIdx(i)}
              >
                <div className="wiki-search-result-icon"><WikiPageIcon icon={page.icon} size={16} /></div>
                <div className="wiki-search-result-body">
                  <div className="wiki-search-result-title">
                    {query ? highlight(page.title || 'Untitled', query) : (page.title || 'Untitled')}
                  </div>
                  {snippet && (
                    <div className="wiki-search-result-snippet">
                      {query ? highlight(snippet, query) : snippet}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="wiki-search-footer">
          <span><kbd>↑↓</kbd> navigate</span>
          <span><kbd>↵</kbd> open</span>
          <span><kbd>esc</kbd> close</span>
        </div>
      </div>
    </div>
  );
}
