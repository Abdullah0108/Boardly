'use client';

import { useState, useRef, useEffect, useCallback } from 'react';

/* ─── helpers ─── */
function uid() {
  return (crypto.randomUUID?.() || Math.random().toString(36).slice(2) + Date.now().toString(36));
}
export function newBlock(type = 'paragraph', html = '') {
  return { id: uid(), type, html, checked: false };
}

function moveCursorToEnd(el) {
  if (!el) return;
  try {
    const range = document.createRange();
    const sel = window.getSelection();
    range.selectNodeContents(el);
    range.collapse(false);
    sel.removeAllRanges();
    sel.addRange(range);
  } catch (_) {}
}
function moveCursorToStart(el) {
  if (!el) return;
  try {
    const range = document.createRange();
    const sel = window.getSelection();
    range.selectNodeContents(el);
    range.collapse(true);
    sel.removeAllRanges();
    sel.addRange(range);
  } catch (_) {}
}
function isAtStart(el) {
  const sel = window.getSelection();
  if (!sel?.rangeCount) return false;
  const range = sel.getRangeAt(0);
  if (!range.collapsed) return false;
  if (range.startOffset !== 0) return false;
  let node = range.startContainer;
  while (node && node !== el) {
    if (node.previousSibling) return false;
    node = node.parentNode;
  }
  return true;
}
function isAtEnd(el) {
  const sel = window.getSelection();
  if (!sel?.rangeCount) return false;
  const range = sel.getRangeAt(0);
  if (!range.collapsed) return false;
  const endNode = range.endContainer;
  const endOffset = range.endOffset;
  if (endNode.nodeType === 3) {
    if (endOffset < endNode.textContent.length) return false;
    let node = endNode;
    while (node && node !== el) {
      if (node.nextSibling) return false;
      node = node.parentNode;
    }
    return true;
  }
  return endNode === el && endOffset === el.childNodes.length;
}

/* ─── Slash menu commands ─── */
const SLASH_COMMANDS = [
  { type: 'h1',        label: 'Heading 1',     icon: 'H1',  desc: 'Large heading' },
  { type: 'h2',        label: 'Heading 2',     icon: 'H2',  desc: 'Medium heading' },
  { type: 'h3',        label: 'Heading 3',     icon: 'H3',  desc: 'Small heading' },
  { type: 'bullet',    label: 'Bullet List',   icon: '•',   desc: 'Unordered list' },
  { type: 'numbered',  label: 'Numbered List', icon: '1.',  desc: 'Ordered list' },
  { type: 'checklist', label: 'To-do',         icon: '☐',   desc: 'Checkbox items' },
  { type: 'quote',     label: 'Quote',         icon: '"',   desc: 'Blockquote' },
  { type: 'code',      label: 'Code',          icon: '</>',  desc: 'Code block' },
  { type: 'divider',   label: 'Divider',       icon: '─',   desc: 'Horizontal line' },
];

/* ─── Format toolbar ─── */
function FormatBar({ top, left, onFormat }) {
  return (
    <div className="wiki-fbar" style={{ top, left }}>
      <button onMouseDown={e => { e.preventDefault(); onFormat('bold'); }}><strong>B</strong></button>
      <button onMouseDown={e => { e.preventDefault(); onFormat('italic'); }}><em>I</em></button>
      <button onMouseDown={e => { e.preventDefault(); onFormat('underline'); }}><u>U</u></button>
      <button onMouseDown={e => { e.preventDefault(); onFormat('strikeThrough'); }} style={{ textDecoration: 'line-through' }}>S</button>
      <div className="wiki-fbar-sep" />
      <button onMouseDown={e => {
        e.preventDefault();
        const sel = window.getSelection();
        if (sel && !sel.isCollapsed) {
          const txt = sel.toString();
          document.execCommand('insertHTML', false, `<code style="font-family:var(--mono);background:var(--surface3);padding:1px 4px;border-radius:3px;font-size:.88em">${txt}</code>`);
        }
      }} style={{ fontFamily: 'var(--mono)', fontSize: 11 }}>{ `</>` }</button>
      <button onMouseDown={e => {
        e.preventDefault();
        const url = prompt('URL:');
        if (url) document.execCommand('createLink', false, url);
      }}>🔗</button>
    </div>
  );
}

/* ─── Slash dropdown ─── */
function SlashMenu({ query, top, left, onSelect, idx }) {
  const filtered = SLASH_COMMANDS.filter(c =>
    !query || c.label.toLowerCase().startsWith(query.toLowerCase())
  );
  if (!filtered.length) return null;
  return (
    <div className="wiki-slash" style={{ top, left }}>
      {filtered.map((cmd, i) => (
        <button
          key={cmd.type}
          className={`wiki-slash-item${i === idx ? ' active' : ''}`}
          onMouseDown={e => { e.preventDefault(); onSelect(cmd.type); }}
        >
          <span className="wiki-slash-icon">{cmd.icon}</span>
          <div>
            <div className="wiki-slash-label">{cmd.label}</div>
            <div className="wiki-slash-desc">{cmd.desc}</div>
          </div>
        </button>
      ))}
    </div>
  );
}

/* ─── Single editable block ─── */
function Block({ block, index, blocks, onUpdate, onKeyDown, onFocus, activeId, onMount }) {
  const ref = useRef(null);
  const composing = useRef(false);

  useEffect(() => { onMount(block.id, ref.current); });

  // Sync external content changes (not while focused)
  useEffect(() => {
    if (!ref.current || document.activeElement === ref.current) return;
    if (block.type === 'code') {
      if (ref.current.textContent !== block.html) ref.current.textContent = block.html;
    } else {
      if (ref.current.innerHTML !== block.html) ref.current.innerHTML = block.html;
    }
  });

  const handleInput = () => {
    if (composing.current || !ref.current) return;
    const html = block.type === 'code' ? ref.current.textContent : ref.current.innerHTML;
    onUpdate(block.id, { html });
  };

  if (block.type === 'divider') {
    return (
      <div className="wiki-block wiki-block-divider">
        <hr />
      </div>
    );
  }

  const placeholder = {
    paragraph: "Type '/' for commands…",
    h1: 'Heading 1', h2: 'Heading 2', h3: 'Heading 3',
    bullet: 'List item', numbered: 'List item', checklist: 'To-do',
    quote: 'Quote…', code: '// Code here…',
  }[block.type] || '';

  // Numbered list: compute index within run
  let numIdx = 1;
  if (block.type === 'numbered') {
    let s = index;
    while (s > 0 && blocks[s - 1]?.type === 'numbered') s--;
    numIdx = index - s + 1;
  }

  const Tag = { h1: 'h1', h2: 'h2', h3: 'h3', quote: 'blockquote', code: 'pre' }[block.type] || 'div';
  const isActive = activeId === block.id;

  return (
    <div className={`wiki-block wiki-block-${block.type}${isActive ? ' wiki-block-active' : ''}`}>
      {block.type === 'bullet' && <span className="wiki-marker">•</span>}
      {block.type === 'numbered' && <span className="wiki-marker">{numIdx}.</span>}
      {block.type === 'checklist' && (
        <input
          type="checkbox"
          className="wiki-check"
          checked={!!block.checked}
          onChange={e => onUpdate(block.id, { checked: e.target.checked })}
        />
      )}
      <Tag
        ref={ref}
        contentEditable
        suppressContentEditableWarning
        spellCheck
        dir="ltr"
        className={`wiki-ce${!block.html ? ' wiki-ce-empty' : ''}${block.type === 'code' ? ' wiki-code-ce' : ''}`}
        data-ph={placeholder}
        onCompositionStart={() => { composing.current = true; }}
        onCompositionEnd={() => { composing.current = false; handleInput(); }}
        onInput={handleInput}
        onKeyDown={e => onKeyDown(e, block, index, ref)}
        onFocus={() => onFocus(block.id)}
        {...(block.type !== 'code'
          ? { dangerouslySetInnerHTML: { __html: block.html || '' } }
          : {}
        )}
      />
    </div>
  );
}

/* ─── Read-only renderer ─── */
export function WikiReadOnly({ blocks }) {
  if (!blocks?.length) return <div className="wiki-empty-ro">No content yet.</div>;
  return (
    <div className="wiki-editor wiki-readonly">
      {blocks.map((block, index) => {
        if (block.type === 'divider') return <div key={block.id} className="wiki-block wiki-block-divider"><hr /></div>;
        let numIdx = 1;
        if (block.type === 'numbered') {
          let s = index;
          while (s > 0 && blocks[s - 1]?.type === 'numbered') s--;
          numIdx = index - s + 1;
        }
        const Tag = { h1: 'h1', h2: 'h2', h3: 'h3', quote: 'blockquote', code: 'pre' }[block.type] || 'div';
        return (
          <div key={block.id} className={`wiki-block wiki-block-${block.type}`}>
            {block.type === 'bullet' && <span className="wiki-marker">•</span>}
            {block.type === 'numbered' && <span className="wiki-marker">{numIdx}.</span>}
            {block.type === 'checklist' && (
              <input type="checkbox" className="wiki-check" checked={!!block.checked} readOnly />
            )}
            <Tag
              className="wiki-ce"
              {...(block.type !== 'code'
                ? { dangerouslySetInnerHTML: { __html: block.html || '' } }
                : {}
              )}
            >
              {block.type === 'code' ? block.html : undefined}
            </Tag>
          </div>
        );
      })}
    </div>
  );
}

/* ─── Main WikiEditor ─── */
export default function WikiEditor({ value, onChange, readOnly = false }) {
  const [blocks, setBlocks] = useState(() =>
    value?.blocks?.length ? value.blocks : [newBlock('paragraph')]
  );
  const [activeId, setActiveId] = useState(null);
  const [slash, setSlash] = useState(null);   // { blockId, query, top, left }
  const [slashIdx, setSlashIdx] = useState(0);
  const [fbar, setFbar] = useState(null);     // { top, left }

  const blockRefs = useRef({});
  const containerRef = useRef(null);
  const saveTimer = useRef(null);

  // Sync value prop — runs on mount and whenever the first block ID changes
  // (page switch causes a full remount via key prop, so this handles both cases)
  const firstBlockId = value?.blocks?.[0]?.id;
  useEffect(() => {
    if (value?.blocks?.length) setBlocks(value.blocks);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firstBlockId]);

  const emitChange = useCallback((b) => {
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => onChange?.({ blocks: b }), 600);
  }, [onChange]);

  const setAndEmit = useCallback((updater) => {
    setBlocks(prev => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      emitChange(next);
      return next;
    });
  }, [emitChange]);

  const updateBlock = useCallback((id, patch) => {
    setAndEmit(prev => prev.map(b => b.id === id ? { ...b, ...patch } : b));
  }, [setAndEmit]);

  const handleBlockUpdate = useCallback((id, patch) => {
    updateBlock(id, patch);
    if (patch.html !== undefined) {
      const text = patch.html.replace(/<[^>]*>/g, '');
      if (text.startsWith('/')) {
        const query = text.slice(1);
        const el = blockRefs.current[id];
        if (el && containerRef.current) {
          const r = el.getBoundingClientRect();
          const cr = containerRef.current.getBoundingClientRect();
          setSlash({ blockId: id, query, top: r.bottom - cr.top + 4, left: r.left - cr.left });
          setSlashIdx(0);
          return;
        }
      }
      setSlash(null);
    }
  }, [updateBlock]);

  const insertAfter = useCallback((afterId, type = 'paragraph', html = '') => {
    const nb = newBlock(type, html);
    setAndEmit(prev => {
      const i = prev.findIndex(b => b.id === afterId);
      const next = [...prev];
      next.splice(i + 1, 0, nb);
      return next;
    });
    setTimeout(() => {
      const el = blockRefs.current[nb.id];
      if (el) { el.focus(); moveCursorToStart(el); }
    }, 20);
    return nb.id;
  }, [setAndEmit]);

  const deleteBlock = useCallback((id) => {
    setAndEmit(prev => {
      if (prev.length === 1) return [newBlock('paragraph')];
      const idx = prev.findIndex(b => b.id === id);
      const next = prev.filter(b => b.id !== id);
      const prevBlock = prev[idx - 1];
      if (prevBlock) {
        setTimeout(() => {
          const el = blockRefs.current[prevBlock.id];
          if (el) { el.focus(); moveCursorToEnd(el); }
        }, 20);
      }
      return next;
    });
  }, [setAndEmit]);

  const changeType = useCallback((id, type) => {
    setAndEmit(prev => prev.map(b => b.id === id ? { ...b, type } : b));
    setTimeout(() => {
      const el = blockRefs.current[id];
      if (el) { el.focus(); moveCursorToEnd(el); }
    }, 20);
  }, [setAndEmit]);

  const applySlash = useCallback((type) => {
    if (!slash) return;
    const { blockId } = slash;
    const el = blockRefs.current[blockId];
    if (el) el.innerHTML = '';
    if (type === 'divider') {
      setAndEmit(prev => {
        const idx = prev.findIndex(b => b.id === blockId);
        const divider = newBlock('divider');
        const para = newBlock('paragraph');
        const next = [...prev];
        next.splice(idx, 1, divider, para);
        return next;
      });
      setTimeout(() => {
        setBlocks(prev => {
          const idx = prev.findIndex(b => b.type === 'divider' && blockRefs.current[b.id] === undefined);
          return prev;
        });
      }, 20);
    } else {
      setAndEmit(prev => prev.map(b => b.id === blockId ? { ...b, type, html: '' } : b));
      setTimeout(() => {
        const el = blockRefs.current[blockId];
        if (el) { el.focus(); moveCursorToStart(el); }
      }, 20);
    }
    setSlash(null);
  }, [slash, setAndEmit]);

  // Selection → format bar
  useEffect(() => {
    const handler = () => {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed || !sel.toString().trim()) { setFbar(null); return; }
      if (!containerRef.current?.contains(sel.anchorNode)) { setFbar(null); return; }
      try {
        const r = sel.getRangeAt(0).getBoundingClientRect();
        const cr = containerRef.current.getBoundingClientRect();
        setFbar({ top: r.top - cr.top - 44, left: Math.max(4, r.left - cr.left + r.width / 2 - 130) });
      } catch (_) {}
    };
    document.addEventListener('selectionchange', handler);
    return () => document.removeEventListener('selectionchange', handler);
  }, []);

  const handleKeyDown = useCallback((e, block, index, ref) => {
    const el = ref.current;
    if (!el) return;
    const text = el.textContent || '';
    const empty = !text.trim();

    // Slash nav
    if (slash?.blockId === block.id) {
      const filt = SLASH_COMMANDS.filter(c => !slash.query || c.label.toLowerCase().startsWith(slash.query.toLowerCase()));
      if (e.key === 'ArrowDown') { e.preventDefault(); setSlashIdx(i => Math.min(i + 1, filt.length - 1)); return; }
      if (e.key === 'ArrowUp')   { e.preventDefault(); setSlashIdx(i => Math.max(i - 1, 0)); return; }
      if (e.key === 'Escape')    { e.preventDefault(); setSlash(null); return; }
      if (e.key === 'Enter')     { e.preventDefault(); if (filt[slashIdx]) applySlash(filt[slashIdx].type); return; }
    }

    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (block.type === 'code') { document.execCommand('insertHTML', false, '\n'); return; }
      if (['bullet', 'numbered', 'checklist'].includes(block.type) && empty) {
        changeType(block.id, 'paragraph'); return;
      }
      const nextType = ['bullet', 'numbered', 'checklist'].includes(block.type) ? block.type : 'paragraph';
      if (isAtEnd(el) || empty) {
        insertAfter(block.id, nextType);
      } else {
        // Split at cursor
        const sel = window.getSelection();
        if (sel?.rangeCount) {
          const range = sel.getRangeAt(0);
          const afterR = document.createRange();
          try {
            afterR.setStart(range.endContainer, range.endOffset);
            afterR.setEndAfter(el.lastChild || el);
            const frag = afterR.extractContents();
            const tmp = document.createElement('div');
            tmp.appendChild(frag);
            updateBlock(block.id, { html: el.innerHTML });
            insertAfter(block.id, nextType, tmp.innerHTML);
          } catch (_) { insertAfter(block.id, nextType); }
        } else { insertAfter(block.id, nextType); }
      }
    }

    if (e.key === 'Backspace') {
      if (isAtStart(el) && !empty && block.type !== 'paragraph') {
        e.preventDefault(); changeType(block.id, 'paragraph'); return;
      }
      if (empty && blocks.length > 1) {
        e.preventDefault(); deleteBlock(block.id); return;
      }
    }

    if (e.key === 'ArrowUp' && index > 0 && isAtStart(el)) {
      e.preventDefault();
      const prevEl = blockRefs.current[blocks[index - 1].id];
      if (prevEl) { prevEl.focus(); moveCursorToEnd(prevEl); }
    }
    if (e.key === 'ArrowDown' && index < blocks.length - 1 && isAtEnd(el)) {
      e.preventDefault();
      const nextEl = blockRefs.current[blocks[index + 1].id];
      if (nextEl) { nextEl.focus(); moveCursorToStart(nextEl); }
    }

    if (e.key === 'Tab') {
      e.preventDefault();
      if (block.type === 'paragraph') changeType(block.id, 'bullet');
      else if (block.type === 'bullet') changeType(block.id, 'numbered');
    }
  }, [blocks, slash, slashIdx, applySlash, changeType, insertAfter, deleteBlock, updateBlock]);

  const handleMount = useCallback((id, el) => { blockRefs.current[id] = el; }, []);

  if (readOnly) return <WikiReadOnly blocks={blocks} />;

  return (
    <div className="wiki-editor" ref={containerRef}>
      {fbar && (
        <FormatBar top={fbar.top} left={fbar.left} onFormat={cmd => {
          document.execCommand(cmd, false, null);
          setFbar(null);
        }} />
      )}
      {slash && (
        <SlashMenu
          query={slash.query}
          top={slash.top}
          left={slash.left}
          onSelect={applySlash}
          idx={slashIdx}
        />
      )}
      {blocks.map((block, index) => (
        <Block
          key={block.id}
          block={block}
          index={index}
          blocks={blocks}
          onUpdate={handleBlockUpdate}
          onKeyDown={handleKeyDown}
          onFocus={setActiveId}
          activeId={activeId}
          onMount={handleMount}
        />
      ))}
      <div
        className="wiki-editor-pad"
        onClick={() => {
          const last = blocks[blocks.length - 1];
          if (!last || last.type === 'divider' || last.html) {
            const nb = newBlock('paragraph');
            setAndEmit(prev => [...prev, nb]);
            setTimeout(() => { const el = blockRefs.current[nb.id]; if (el) el.focus(); }, 20);
          } else {
            const el = blockRefs.current[last.id];
            if (el) el.focus();
          }
        }}
      />
    </div>
  );
}
