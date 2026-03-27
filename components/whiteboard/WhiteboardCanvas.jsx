'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { supabase } from '@/lib/supabase';

/* ── constants ── */
const COLORS   = ['#fef08a','#bbf7d0','#bfdbfe','#fecaca','#e9d5ff','#fed7aa','#f1f5f9','#1e293b'];
const MIN_ZOOM = 0.08;
const MAX_ZOOM = 5;

/* Corner + edge resize handles: cx/cy are 0–1 fractions of element size */
const HANDLES = [
  { id:'nw', cx:0,   cy:0,   cursor:'nw-resize' },
  { id:'ne', cx:1,   cy:0,   cursor:'ne-resize' },
  { id:'se', cx:1,   cy:1,   cursor:'se-resize' },
  { id:'sw', cx:0,   cy:1,   cursor:'sw-resize' },
  { id:'n',  cx:0.5, cy:0,   cursor:'n-resize'  },
  { id:'s',  cx:0.5, cy:1,   cursor:'s-resize'  },
  { id:'e',  cx:1,   cy:0.5, cursor:'e-resize'  },
  { id:'w',  cx:0,   cy:0.5, cursor:'w-resize'  },
];

/* screen → canvas coordinates */
function s2c(sx, sy, pan, zoom) {
  return { x: (sx - pan.x) / zoom, y: (sy - pan.y) / zoom };
}

/* ══════════════════════════════════════════════════
   Sub-components
══════════════════════════════════════════════════ */

/* Sticky Note */
function StickyNote({ el, onPointerDown, onUpdate }) {
  const [text,    setText]    = useState(el.content?.text ?? '');
  const [editing, setEditing] = useState(false);
  const taRef = useRef(null);

  useEffect(() => { setText(el.content?.text ?? ''); }, [el.content?.text]);

  const startEdit = (e) => { e.stopPropagation(); setEditing(true); setTimeout(() => taRef.current?.focus(), 0); };
  const endEdit   = async () => {
    setEditing(false);
    if (text !== (el.content?.text ?? '')) {
      await onUpdate(el.id, { content: { ...el.content, text } }, false);
    }
  };

  return (
    <div
      style={{ position:'absolute', inset:0, background: el.style?.fill || '#fef08a', borderRadius:8,
        boxShadow:'2px 4px 16px rgba(0,0,0,.14)', padding:'10px 12px',
        display:'flex', flexDirection:'column', cursor:'move' }}
      onPointerDown={editing ? e => e.stopPropagation() : onPointerDown}
      onDoubleClick={startEdit}
    >
      <div style={{ fontSize:9, fontWeight:700, letterSpacing:'.06em', textTransform:'uppercase', color:'rgba(0,0,0,.4)', marginBottom:6 }}>Note</div>
      {editing ? (
        <textarea ref={taRef} value={text} onChange={e => setText(e.target.value)} onBlur={endEdit}
          style={{ flex:1, background:'transparent', border:'none', outline:'none', resize:'none', fontSize:13, fontFamily:'inherit', lineHeight:1.6, color:'#1a1a1a' }} />
      ) : (
        <div style={{ flex:1, fontSize:13, lineHeight:1.6, color:'#1a1a1a', wordBreak:'break-word', whiteSpace:'pre-wrap' }}>
          {text || <span style={{ opacity:.35 }}>Double-click to write…</span>}
        </div>
      )}
    </div>
  );
}

/* Shape (rect / circle) */
function ShapeEl({ el, onPointerDown }) {
  const s = el.style || {};
  return (
    <div
      style={{ position:'absolute', inset:0, background: s.fill||'#bfdbfe',
        border:`${s.strokeWidth||2}px solid ${s.stroke||'#64748b'}`,
        borderRadius: el.type === 'circle' ? '50%' : 8, cursor:'move' }}
      onPointerDown={onPointerDown}
    />
  );
}

/* Text block */
function TextEl({ el, onPointerDown, onUpdate }) {
  const [text,    setText]    = useState(el.content?.text ?? 'Text');
  const [editing, setEditing] = useState(false);
  const taRef = useRef(null);

  useEffect(() => { setText(el.content?.text ?? 'Text'); }, [el.content?.text]);

  const startEdit = (e) => { e.stopPropagation(); setEditing(true); setTimeout(() => taRef.current?.focus(), 0); };
  const endEdit   = async () => {
    setEditing(false);
    if (text !== (el.content?.text ?? '')) {
      await onUpdate(el.id, { content: { ...el.content, text } }, false);
    }
  };

  const fs = el.content?.fontSize || 16;

  return (
    <div
      style={{ position:'absolute', inset:0, padding:4, display:'flex', alignItems:'flex-start', cursor:'move' }}
      onPointerDown={editing ? e => e.stopPropagation() : onPointerDown}
      onDoubleClick={startEdit}
    >
      {editing ? (
        <textarea ref={taRef} value={text} onChange={e => setText(e.target.value)} onBlur={endEdit}
          style={{ width:'100%', height:'100%', background:'transparent', border:'none', outline:'none', resize:'none', fontSize:fs, fontFamily:'inherit', lineHeight:1.4, color:'var(--text)', fontWeight: el.content?.bold ? 700 : 400 }} />
      ) : (
        <div style={{ fontSize:fs, fontWeight: el.content?.bold ? 700 : 400, lineHeight:1.4, color:'var(--text)', wordBreak:'break-word', whiteSpace:'pre-wrap' }}>
          {text}
        </div>
      )}
    </div>
  );
}

/* ══════════════════════════════════════════════════
   Main Canvas
══════════════════════════════════════════════════ */
export default function WhiteboardCanvas({ board, user, member, allMembers, onBack, onConvertToTask }) {
  const [elements,    setElements]    = useState([]);
  const [selected,    setSelected]    = useState(null);
  const [tool,        setTool]        = useState('select');
  const [activeColor, setActiveColor] = useState('#fef08a');
  const [loading,     setLoading]     = useState(true);
  const [pan,         setPan]         = useState({ x: 0, y: 0 });
  const [zoom,        setZoom]        = useState(1);
  const [cursors,     setCursors]     = useState({});

  /* refs to avoid stale closures in event handlers */
  const panRef      = useRef({ x:0, y:0 });
  const zoomRef     = useRef(1);
  const dragRef     = useRef(null);
  const elemRef     = useRef([]);
  const selectedRef = useRef(null);
  const toolRef     = useRef('select');
  const colorRef    = useRef('#fef08a');
  const stageRef    = useRef(null);
  const broadcastRef = useRef(null);
  const lastCursorTs = useRef(0);
  const historyRef  = useRef([]);
  const histIdxRef  = useRef(-1);

  /* sync refs */
  useEffect(() => { elemRef.current     = elements;     }, [elements]);
  useEffect(() => { selectedRef.current = selected;     }, [selected]);
  useEffect(() => { toolRef.current     = tool;         }, [tool]);
  useEffect(() => { colorRef.current    = activeColor;  }, [activeColor]);

  const setPanZoom = (p, z) => { panRef.current = p; zoomRef.current = z; setPan({ ...p }); setZoom(z); };

  const boardId = board?.id;
  const wsId    = board?.workspace_id;

  /* ── Load elements ── */
  useEffect(() => {
    if (!boardId) return;
    supabase.from('whiteboard_elements').select('*').eq('board_id', boardId).order('z_index')
      .then(({ data }) => { setElements(data ?? []); setLoading(false); });
  }, [boardId]);

  /* ── Realtime (elements + cursors) ── */
  useEffect(() => {
    if (!boardId || !user?.id) return;

    const ch = supabase.channel(`wb_${boardId}`)
      .on('postgres_changes', { event:'INSERT', schema:'public', table:'whiteboard_elements', filter:`board_id=eq.${boardId}` },
        ({ new: n }) => { if (n.created_by === user.id) return; setElements(p => [...p, n]); })
      .on('postgres_changes', { event:'UPDATE', schema:'public', table:'whiteboard_elements', filter:`board_id=eq.${boardId}` },
        ({ new: n }) => { if (n.updated_by === user.id) return; setElements(p => p.map(e => e.id === n.id ? n : e)); })
      .on('postgres_changes', { event:'DELETE', schema:'public', table:'whiteboard_elements', filter:`board_id=eq.${boardId}` },
        ({ old: o }) => setElements(p => p.filter(e => e.id !== o.id)))
      .on('broadcast', { event:'cursor' }, ({ payload: c }) => {
        if (c.uid === user.id) return;
        setCursors(p => ({ ...p, [c.uid]: c }));
        // expire after 4 s
        const ts = c.ts;
        setTimeout(() => setCursors(p => { const n = { ...p }; if (n[c.uid]?.ts === ts) delete n[c.uid]; return n; }), 4000);
      })
      .subscribe();

    broadcastRef.current = ch;
    return () => supabase.removeChannel(ch);
  }, [boardId, user?.id]);

  /* ── History helpers ── */
  const pushH = useCallback((action) => {
    historyRef.current = historyRef.current.slice(0, histIdxRef.current + 1);
    historyRef.current.push(action);
    histIdxRef.current = historyRef.current.length - 1;
  }, []);

  const undo = useCallback(async () => {
    if (histIdxRef.current < 0) return;
    const a = historyRef.current[histIdxRef.current--];
    if (a.type === 'add')    { await supabase.from('whiteboard_elements').delete().eq('id', a.el.id); setElements(p => p.filter(e => e.id !== a.el.id)); setSelected(null); }
    if (a.type === 'delete') { const { data } = await supabase.from('whiteboard_elements').insert(a.el).select().single(); if (data) setElements(p => [...p, data]); }
    if (a.type === 'change') { await supabase.from('whiteboard_elements').update({ ...a.prev, updated_by: user?.id }).eq('id', a.id); setElements(p => p.map(e => e.id === a.id ? { ...e, ...a.prev } : e)); }
  }, [user?.id]);

  const redo = useCallback(async () => {
    if (histIdxRef.current >= historyRef.current.length - 1) return;
    const a = historyRef.current[++histIdxRef.current];
    if (a.type === 'add')    { const { data } = await supabase.from('whiteboard_elements').insert(a.el).select().single(); if (data) setElements(p => [...p, data]); }
    if (a.type === 'delete') { await supabase.from('whiteboard_elements').delete().eq('id', a.el.id); setElements(p => p.filter(e => e.id !== a.el.id)); setSelected(null); }
    if (a.type === 'change') { await supabase.from('whiteboard_elements').update({ ...a.next, updated_by: user?.id }).eq('id', a.id); setElements(p => p.map(e => e.id === a.id ? { ...e, ...a.next } : e)); }
  }, [user?.id]);

  /* ── Keyboard shortcuts ── */
  useEffect(() => {
    const kd = (e) => {
      const inInput = ['INPUT','TEXTAREA'].includes(document.activeElement?.tagName);
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key === 'z') { e.preventDefault(); undo(); return; }
      if ((e.ctrlKey || e.metaKey) && (e.key === 'y' || (e.shiftKey && e.key === 'Z'))) { e.preventDefault(); redo(); return; }
      if (inInput) return;
      if (e.key === 'Delete' || e.key === 'Backspace') deleteSelected();
      if (e.key === 'Escape') setSelected(null);
      if (e.key === 'v') setTool('select');
      if (e.key === 's') setTool('sticky');
      if (e.key === 'r') setTool('rect');
      if (e.key === 'o') setTool('circle');
      if (e.key === 't') setTool('text');
      if (e.key === ' ') { e.preventDefault(); /* space = pan handled in onPointerDown */ }
    };
    window.addEventListener('keydown', kd);
    return () => window.removeEventListener('keydown', kd);
  }, [undo, redo]);

  /* ── Wheel: non-passive ── */
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const onWheel = (e) => {
      e.preventDefault();
      const r  = el.getBoundingClientRect();
      const sx = e.clientX - r.left, sy = e.clientY - r.top;
      const f  = e.deltaY < 0 ? 1.1 : 1 / 1.1;
      const nz = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoomRef.current * f));
      const np = {
        x: sx - (sx - panRef.current.x) * (nz / zoomRef.current),
        y: sy - (sy - panRef.current.y) * (nz / zoomRef.current),
      };
      setPanZoom(np, nz);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  /* ── CRUD ── */
  const addEl = useCallback(async (type, cx, cy) => {
    const D = {
      sticky: { w:200, h:160, content:{ text:'' },              style:{ fill: colorRef.current } },
      rect:   { w:160, h:120, content:{},                       style:{ fill: colorRef.current, stroke:'#64748b', strokeWidth:2 } },
      circle: { w:120, h:120, content:{},                       style:{ fill: colorRef.current, stroke:'#64748b', strokeWidth:2 } },
      text:   { w:200, h:60,  content:{ text:'Text', fontSize:18 }, style:{ fill:'transparent' } },
    };
    const d = D[type]; if (!d) return;
    const el = { board_id:boardId, workspace_id:wsId, type, x:cx-d.w/2, y:cy-d.h/2, width:d.w, height:d.h, content:d.content, style:d.style, z_index:elemRef.current.length, created_by:user?.id, updated_by:user?.id };
    const { data } = await supabase.from('whiteboard_elements').insert(el).select().single();
    if (data) { setElements(p => [...p, data]); setSelected(data.id); pushH({ type:'add', el:data }); }
  }, [boardId, wsId, user?.id, pushH]);

  const updateEl = useCallback(async (id, changes, addHist = true) => {
    const prev = elemRef.current.find(e => e.id === id);
    if (!prev) return;
    const upd = { ...changes, updated_by: user?.id };
    setElements(p => p.map(e => e.id === id ? { ...e, ...upd } : e));
    await supabase.from('whiteboard_elements').update(upd).eq('id', id);
    if (addHist) pushH({ type:'change', id, prev, next: changes });
  }, [user?.id, pushH]);

  const deleteSelected = useCallback(async () => {
    const id = selectedRef.current;
    if (!id) return;
    const el = elemRef.current.find(e => e.id === id);
    if (!el) return;
    setElements(p => p.filter(e => e.id !== id));
    setSelected(null);
    await supabase.from('whiteboard_elements').delete().eq('id', id);
    pushH({ type:'delete', el });
  }, [pushH]);

  /* ── Stage coord helpers ── */
  const sp2 = (e) => {
    const r = stageRef.current?.getBoundingClientRect();
    return r ? { x: e.clientX - r.left, y: e.clientY - r.top } : { x:0, y:0 };
  };
  const cp2 = (e) => { const sp = sp2(e); return s2c(sp.x, sp.y, panRef.current, zoomRef.current); };

  /* ── Pointer events ── */
  const onStagePointerDown = (e) => {
    if (e.button === 1) {                              /* middle-click → pan */
      dragRef.current = { type:'pan', sx:e.clientX, sy:e.clientY, px:panRef.current.x, py:panRef.current.y };
      e.preventDefault(); return;
    }

    const onCanvas = e.target === stageRef.current || e.target.classList.contains('wb-canvas') || e.target.classList.contains('wb-grid-rect');

    if (!onCanvas) return;                             /* click was on an element */

    setSelected(null);

    if (toolRef.current !== 'select') {                /* place new element */
      const c = cp2(e);
      addEl(toolRef.current, c.x, c.y);
      setTool('select');
      return;
    }

    dragRef.current = { type:'pan', sx:e.clientX, sy:e.clientY, px:panRef.current.x, py:panRef.current.y };
  };

  const onStagePointerMove = (e) => {
    /* broadcast cursor */
    const now = Date.now();
    if (now - lastCursorTs.current > 50) {
      lastCursorTs.current = now;
      const c = cp2(e);
      broadcastRef.current?.send({ type:'broadcast', event:'cursor', payload:{ uid:user?.id, name:member?.full_name || user?.email || 'User', x:c.x, y:c.y, ts:now } });
    }

    if (!dragRef.current) return;
    const dr = dragRef.current;

    if (dr.type === 'pan') {
      const np = { x: dr.px + (e.clientX - dr.sx), y: dr.py + (e.clientY - dr.sy) };
      setPanZoom(np, zoomRef.current);

    } else if (dr.type === 'move') {
      const c = cp2(e);
      const nx = c.x - dr.ox, ny = c.y - dr.oy;
      setElements(p => p.map(el => el.id === dr.id ? { ...el, x:nx, y:ny } : el));
      dr.lx = nx; dr.ly = ny;

    } else if (dr.type === 'resize') {
      const c  = cp2(e);
      const dx = c.x - dr.scx, dy = c.y - dr.scy;
      const h  = dr.handle;
      let { x, y, w, h: ht } = dr.s0;
      if (h.includes('e')) w  = Math.max(60, dr.s0.w + dx);
      if (h.includes('s')) ht = Math.max(40, dr.s0.h + dy);
      if (h.includes('w')) { x = dr.s0.x + Math.min(dx, dr.s0.w - 60); w = Math.max(60, dr.s0.w - dx); }
      if (h.includes('n')) { y = dr.s0.y + Math.min(dy, dr.s0.h - 40); ht = Math.max(40, dr.s0.h - dy); }
      setElements(p => p.map(el => el.id === dr.id ? { ...el, x, y, width:w, height:ht } : el));
      dr.lr = { x, y, width:w, height:ht };
    }
  };

  const onStagePointerUp = async () => {
    const dr = dragRef.current;
    dragRef.current = null;
    if (!dr) return;
    if (dr.type === 'move'   && dr.lx !== undefined) await updateEl(dr.id, { x:dr.lx, y:dr.ly }, true);
    if (dr.type === 'resize' && dr.lr)               await updateEl(dr.id, dr.lr, false);
  };

  const onElPointerDown = (e, el) => {
    if (toolRef.current !== 'select') return;
    e.stopPropagation();
    setSelected(el.id);
    const c = cp2(e);
    dragRef.current = { type:'move', id:el.id, ox: c.x - el.x, oy: c.y - el.y };
  };

  const onHandlePointerDown = (e, el, handle) => {
    e.stopPropagation(); e.preventDefault();
    const c = cp2(e);
    dragRef.current = { type:'resize', id:el.id, handle, scx:c.x, scy:c.y, s0:{ x:el.x, y:el.y, w:el.width, h:el.height } };
  };

  /* ── Zoom buttons ── */
  const zoomBy = (f) => {
    const r = stageRef.current?.getBoundingClientRect();
    const cx = (r?.width || 0) / 2, cy = (r?.height || 0) / 2;
    const nz = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoomRef.current * f));
    const np = { x: cx - (cx - panRef.current.x) * (nz / zoomRef.current), y: cy - (cy - panRef.current.y) * (nz / zoomRef.current) };
    setPanZoom(np, nz);
  };

  /* ── Render element ── */
  const renderEl = (el) => {
    const isSel = selected === el.id;
    return (
      <div key={el.id} style={{ position:'absolute', left:el.x, top:el.y, width:el.width, height:el.height, zIndex: el.z_index || 0 }}>
        {el.type === 'sticky' && <StickyNote el={el} onPointerDown={e => onElPointerDown(e, el)} onUpdate={updateEl} />}
        {(el.type === 'rect' || el.type === 'circle') && <ShapeEl el={el} onPointerDown={e => onElPointerDown(e, el)} />}
        {el.type === 'text'   && <TextEl   el={el} onPointerDown={e => onElPointerDown(e, el)} onUpdate={updateEl} />}

        {isSel && (
          <>
            <div style={{ position:'absolute', inset:-2.5, border:'2.5px solid #3b82f6', borderRadius: el.type === 'circle' ? '50%' : 8, pointerEvents:'none', zIndex:10 }} />
            {HANDLES.map(h => (
              <div key={h.id}
                style={{ position:'absolute', width:9, height:9, background:'#fff', border:'2px solid #3b82f6', borderRadius:2, cursor:h.cursor, zIndex:11, left: h.cx * el.width - 4.5, top: h.cy * el.height - 4.5 }}
                onPointerDown={e => onHandlePointerDown(e, el, h.id)}
              />
            ))}
          </>
        )}
      </div>
    );
  };

  /* ── Toolbar ── */
  const selEl = elements.find(e => e.id === selected);

  const TOOLS = [
    { id:'select', svg: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M5 3l14 9-7 1-3 7z"/></svg>, title:'Select (V)' },
    { id:'sticky', svg: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="9" y1="21" x2="9" y2="9"/></svg>, title:'Sticky Note (S)' },
    { id:'rect',   svg: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="5" width="18" height="14" rx="2"/></svg>, title:'Rectangle (R)' },
    { id:'circle', svg: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="9"/></svg>, title:'Circle (O)' },
    { id:'text',   svg: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="4 7 4 4 20 4 20 7"/><line x1="9" y1="20" x2="15" y2="20"/><line x1="12" y1="4" x2="12" y2="20"/></svg>, title:'Text (T)' },
  ];

  if (loading) return (
    <div style={{ flex:1, display:'flex', alignItems:'center', justifyContent:'center', gap:10, color:'var(--text3)' }}>
      <div className="spinner" /> Loading board…
    </div>
  );

  return (
    <div style={{ display:'flex', flexDirection:'column', height:'100%' }}>

      {/* ── Toolbar ── */}
      <div className="wb-toolbar">
        {/* Back */}
        <button className="wb-tool-btn" onClick={onBack} style={{ gap:5, fontWeight:600, paddingRight:10 }}>
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><polyline points="15 18 9 12 15 6"/></svg>
          Boards
        </button>
        <div className="wb-divider" />

        {/* Board name */}
        <span className="wb-board-name">{board?.name}</span>
        <div className="wb-divider" />

        {/* Tools */}
        {TOOLS.map(t => (
          <button key={t.id} className={`wb-tool-btn${tool === t.id ? ' active' : ''}`} onClick={() => setTool(t.id)} title={t.title}>
            {t.svg}
          </button>
        ))}

        <div className="wb-divider" />

        {/* Colors */}
        {COLORS.map(c => (
          <button key={c} className={`wb-swatch${activeColor === c ? ' active' : ''}`}
            style={{ background: c, boxShadow: activeColor === c ? `0 0 0 2px var(--surface), 0 0 0 3.5px ${c}` : 'none' }}
            onClick={() => {
              setActiveColor(c);
              if (selEl && ['sticky','rect','circle'].includes(selEl.type)) {
                updateEl(selEl.id, { style: { ...selEl.style, fill: c } }, false);
              }
            }}
          />
        ))}

        <div className="wb-divider" />

        {/* Undo / redo */}
        <button className="wb-tool-btn" onClick={undo} title="Undo (Ctrl+Z)">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 .49-3.51"/></svg>
        </button>
        <button className="wb-tool-btn" onClick={redo} title="Redo (Ctrl+Y)">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-.49-3.51"/></svg>
        </button>

        {/* Selection actions */}
        {selEl && (
          <>
            <div className="wb-divider" />
            {selEl.type === 'sticky' && (
              <button className="wb-tool-btn" style={{ fontSize:11 }} onClick={() => onConvertToTask?.(selEl)} title="Convert to task">
                → Task
              </button>
            )}
            <button className="wb-tool-btn" style={{ color:'var(--red)', gap:4 }} onClick={deleteSelected} title="Delete (Del)">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>
              Delete
            </button>
          </>
        )}

        {/* Zoom controls */}
        <div style={{ marginLeft:'auto', display:'flex', alignItems:'center', gap:4 }}>
          <button className="wb-tool-btn" onClick={() => zoomBy(1.25)} title="Zoom in">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
          </button>
          <span className="wb-zoom-val">{Math.round(zoom * 100)}%</span>
          <button className="wb-tool-btn" onClick={() => zoomBy(1/1.25)} title="Zoom out">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><line x1="5" y1="12" x2="19" y2="12"/></svg>
          </button>
          <button className="wb-tool-btn" onClick={() => setPanZoom({ x:0, y:0 }, 1)} title="Reset view" style={{ fontSize:10 }}>Reset</button>
        </div>
      </div>

      {/* ── Stage ── */}
      <div
        ref={stageRef}
        className="wb-stage"
        style={{ cursor: tool !== 'select' ? 'crosshair' : dragRef.current?.type === 'pan' ? 'grabbing' : 'default' }}
        onPointerDown={onStagePointerDown}
        onPointerMove={onStagePointerMove}
        onPointerUp={onStagePointerUp}
        onPointerLeave={onStagePointerUp}
      >
        {/* Dot-grid background (moves with pan, gives infinite illusion) */}
        <svg className="wb-grid" xmlns="http://www.w3.org/2000/svg" style={{ position:'absolute', inset:0, width:'100%', height:'100%', pointerEvents:'none' }}>
          <defs>
            <pattern id="wbdots" x={pan.x % (24*zoom)} y={pan.y % (24*zoom)} width={24*zoom} height={24*zoom} patternUnits="userSpaceOnUse">
              <circle cx="0.5" cy="0.5" r="1" fill="var(--border2)" />
            </pattern>
          </defs>
          <rect className="wb-grid-rect" width="100%" height="100%" fill="url(#wbdots)" />
        </svg>

        {/* Canvas layer */}
        <div className="wb-canvas" style={{ transform:`translate(${pan.x}px,${pan.y}px) scale(${zoom})`, transformOrigin:'0 0', position:'absolute', top:0, left:0, willChange:'transform' }}>
          {elements.map(renderEl)}
        </div>

        {/* Live cursors (screen space) */}
        {Object.values(cursors).map(c => {
          const sx = c.x * zoom + pan.x;
          const sy = c.y * zoom + pan.y;
          return (
            <div key={c.uid} className="wb-cursor" style={{ left:sx, top:sy }}>
              <svg width="13" height="17" viewBox="0 0 13 17" fill="#3b82f6"><path d="M0 0 L13 8 L7.5 10 L5.5 17 Z"/></svg>
              <span className="wb-cursor-label">{(c.name || 'User').split(' ')[0]}</span>
            </div>
          );
        })}

        {/* Hint when a non-select tool is active */}
        {tool !== 'select' && (
          <div className="wb-tool-hint">Click anywhere on the canvas to place · Esc to cancel</div>
        )}
      </div>
    </div>
  );
}
