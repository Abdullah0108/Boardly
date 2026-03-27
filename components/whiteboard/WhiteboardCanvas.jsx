'use client';
import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { supabase } from '@/lib/supabase';

// ─────────────────────────────────────────────────────────────────────────────
// Constants
// ─────────────────────────────────────────────────────────────────────────────
const GRID = 20;
const MIN_Z = 0.05, MAX_Z = 5;

const SHAPE_DEFAULTS = {
  rect:          { w: 160, h: 70,  fill: '#ffffff', stroke: '#334155' },
  rounded:       { w: 160, h: 70,  fill: '#ffffff', stroke: '#334155' },
  circle:        { w: 100, h: 100, fill: '#ffffff', stroke: '#334155' },
  diamond:       { w: 130, h: 90,  fill: '#ffffff', stroke: '#334155' },
  decision:      { w: 130, h: 90,  fill: '#fef9c3', stroke: '#ca8a04' },
  parallelogram: { w: 160, h: 70,  fill: '#ffffff', stroke: '#334155' },
  cylinder:      { w: 90,  h: 110, fill: '#dbeafe', stroke: '#3b82f6' },
  cloud:         { w: 160, h: 100, fill: '#f0fdf4', stroke: '#16a34a' },
  hexagon:       { w: 120, h: 90,  fill: '#ffffff', stroke: '#334155' },
  container:     { w: 320, h: 220, fill: '#94a3b8', stroke: '#64748b' },
  swimlane:      { w: 500, h: 280, fill: '#94a3b8', stroke: '#64748b' },
  text:          { w: 160, h: 40,  fill: 'transparent', stroke: 'none' },
  api:           { w: 150, h: 65,  fill: '#ede9fe', stroke: '#7c3aed' },
  db:            { w: 90,  h: 110, fill: '#dbeafe', stroke: '#2563eb' },
  cache:         { w: 110, h: 65,  fill: '#fef3c7', stroke: '#d97706' },
  queue:         { w: 140, h: 75,  fill: '#fce7f3', stroke: '#db2777' },
  auth:          { w: 120, h: 65,  fill: '#dcfce7', stroke: '#16a34a' },
  service:       { w: 140, h: 65,  fill: '#f0f9ff', stroke: '#0284c7' },
};

const FILL_COLORS   = ['#ffffff','#fef9c3','#dbeafe','#dcfce7','#fce7f3','#ede9fe','#ffedd5','#f1f5f9'];
const STROKE_COLORS = ['#334155','#2563eb','#16a34a','#dc2626','#7c3aed','#d97706','#db2777','#64748b'];

// ─────────────────────────────────────────────────────────────────────────────
// Port helpers
// ─────────────────────────────────────────────────────────────────────────────
function elPorts(el) {
  return {
    N: { x: el.x + el.w / 2, y: el.y },
    E: { x: el.x + el.w,     y: el.y + el.h / 2 },
    S: { x: el.x + el.w / 2, y: el.y + el.h },
    W: { x: el.x,             y: el.y + el.h / 2 },
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Connector routing
// ─────────────────────────────────────────────────────────────────────────────
function connPath(conn, elemMap) {
  let from, to;
  if (conn.fromId && elemMap[conn.fromId]) {
    const ports = elPorts(elemMap[conn.fromId]);
    from = ports[conn.fromPort] || ports.S;
  } else { from = conn.startPt; }
  if (conn.toId && elemMap[conn.toId]) {
    const ports = elPorts(elemMap[conn.toId]);
    to = ports[conn.toPort] || ports.N;
  } else { to = conn.endPt; }
  if (!from || !to) return { d: '', from: { x: 0, y: 0 }, to: { x: 0, y: 0 } };

  let d;
  // arrowPre = the point just before `to` so we get the correct last-segment direction
  let arrowPre = from;
  switch (conn.connType) {
    case 'straight':
      d = `M ${from.x} ${from.y} L ${to.x} ${to.y}`;
      arrowPre = from;
      break;
    case 'curved': {
      const dx = to.x - from.x;
      d = `M ${from.x} ${from.y} C ${from.x + dx * 0.5} ${from.y} ${to.x - dx * 0.5} ${to.y} ${to.x} ${to.y}`;
      // approximate last tangent: from control point 2 to end
      arrowPre = { x: to.x - dx * 0.5, y: to.y };
      break;
    }
    default: { // elbow
      const mx = (from.x + to.x) / 2;
      d = `M ${from.x} ${from.y} L ${mx} ${from.y} L ${mx} ${to.y} L ${to.x} ${to.y}`;
      // last segment is vertical into `to` from {mx, to.y} — but if mx===to.x it's a straight line
      arrowPre = { x: mx, y: to.y };
    }
  }
  return { d, from, to, arrowPre };
}

// Solid filled arrowhead — uses last-segment direction
function arrowHead(arrowPre, to) {
  if (!arrowPre || !to) return '';
  const dx = to.x - arrowPre.x, dy = to.y - arrowPre.y;
  const len = Math.hypot(dx, dy);
  if (len < 0.5) return '';
  const ux = dx / len, uy = dy / len;
  const L = 11, W = 5; // length, half-width
  const ax = to.x - ux * L - uy * W;
  const ay = to.y - uy * L + ux * W;
  const bx = to.x - ux * L + uy * W;
  const by = to.y - uy * L - ux * W;
  return `M ${ax} ${ay} L ${to.x} ${to.y} L ${bx} ${by} Z`;
}

function snap(v) { return Math.round(v / GRID) * GRID; }

// ─────────────────────────────────────────────────────────────────────────────
// Shape SVG
// ─────────────────────────────────────────────────────────────────────────────
function ShapeBody({ type, w, h, fill, stroke }) {
  const sw = 1.5;
  switch (type) {
    case 'rect':
      return <rect x={0} y={0} width={w} height={h} fill={fill} stroke={stroke} strokeWidth={sw} />;
    case 'rounded':
      return <rect x={0} y={0} width={w} height={h} rx={10} fill={fill} stroke={stroke} strokeWidth={sw} />;
    case 'circle':
      return <ellipse cx={w/2} cy={h/2} rx={w/2} ry={h/2} fill={fill} stroke={stroke} strokeWidth={sw} />;
    case 'diamond':
    case 'decision': {
      const pts = `${w/2},0 ${w},${h/2} ${w/2},${h} 0,${h/2}`;
      return <polygon points={pts} fill={fill} stroke={stroke} strokeWidth={sw} />;
    }
    case 'parallelogram': {
      const sk = 18;
      return <polygon points={`${sk},0 ${w},0 ${w-sk},${h} 0,${h}`} fill={fill} stroke={stroke} strokeWidth={sw} />;
    }
    case 'cylinder': {
      const rx = w / 2, ry = 12;
      return (
        <g>
          <rect x={0} y={ry} width={w} height={h - ry * 2} fill={fill} stroke="none" />
          <line x1={0} y1={ry} x2={0} y2={h - ry} stroke={stroke} strokeWidth={sw} />
          <line x1={w} y1={ry} x2={w} y2={h - ry} stroke={stroke} strokeWidth={sw} />
          <ellipse cx={w/2} cy={h - ry} rx={rx} ry={ry} fill={fill} stroke={stroke} strokeWidth={sw} />
          <ellipse cx={w/2} cy={ry} rx={rx} ry={ry} fill={fill} stroke={stroke} strokeWidth={sw} />
        </g>
      );
    }
    case 'hexagon': {
      const cx = w / 2, cy = h / 2, r = Math.min(w, h) / 2 - 1;
      const pts = Array.from({ length: 6 }, (_, i) => {
        const a = (Math.PI / 3) * i - Math.PI / 6;
        return `${cx + r * Math.cos(a)},${cy + r * Math.sin(a)}`;
      }).join(' ');
      return <polygon points={pts} fill={fill} stroke={stroke} strokeWidth={sw} />;
    }
    case 'cloud': {
      const p = `M ${w*0.18} ${h*0.72} a${w*0.14} ${h*0.22} 0 0 1 ${w*0.04} ${-h*0.28} a${w*0.14} ${h*0.18} 0 0 1 ${w*0.2} ${-h*0.14} a${w*0.12} ${h*0.18} 0 0 1 ${w*0.26} ${-h*0.08} a${w*0.14} ${h*0.18} 0 0 1 ${w*0.18} ${h*0.14} a${w*0.12} ${h*0.18} 0 0 1 ${w*0.04} ${h*0.28} Z`;
      return <path d={p} fill={fill} stroke={stroke} strokeWidth={sw} />;
    }
    case 'container':
      return (
        <g>
          <rect x={0} y={0} width={w} height={h} rx={4} fill={fill} fillOpacity={0.12} stroke={stroke} strokeWidth={sw} strokeDasharray="6 3" />
          <rect x={0} y={0} width={w} height={22} rx={4} fill={stroke} fillOpacity={0.15} />
        </g>
      );
    case 'swimlane':
      return (
        <g>
          <rect x={0} y={0} width={w} height={h} rx={4} fill={fill} fillOpacity={0.08} stroke={stroke} strokeWidth={sw} />
          <rect x={0} y={0} width={38} height={h} fill={stroke} fillOpacity={0.12} />
          <line x1={38} y1={0} x2={38} y2={h} stroke={stroke} strokeWidth={sw} />
        </g>
      );
    case 'text':
      return <rect x={0} y={0} width={w} height={h} fill="transparent" stroke="none" />;
    case 'api':
      return (
        <g>
          <rect x={0} y={0} width={w} height={h} rx={6} fill={fill} stroke={stroke} strokeWidth={sw} />
          <text x={w/2} y={h/2-4} textAnchor="middle" fontSize={10} fill={stroke} fontWeight={700} style={{pointerEvents:'none'}}>API</text>
          <text x={w/2} y={h/2+9} textAnchor="middle" fontSize={8} fill={stroke} opacity={0.65} style={{pointerEvents:'none'}}>Gateway</text>
        </g>
      );
    case 'db': {
      const rx = w / 2, ry = 11;
      return (
        <g>
          <rect x={0} y={ry} width={w} height={h - ry * 2} fill={fill} stroke="none" />
          <line x1={0} y1={ry} x2={0} y2={h - ry} stroke={stroke} strokeWidth={sw} />
          <line x1={w} y1={ry} x2={w} y2={h - ry} stroke={stroke} strokeWidth={sw} />
          <ellipse cx={w/2} cy={h - ry} rx={rx} ry={ry} fill={fill} stroke={stroke} strokeWidth={sw} />
          <ellipse cx={w/2} cy={h/2} rx={rx} ry={ry} fill={fill} stroke={stroke} strokeWidth={sw} />
          <ellipse cx={w/2} cy={ry} rx={rx} ry={ry} fill={fill} stroke={stroke} strokeWidth={sw} />
        </g>
      );
    }
    case 'cache':
      return (
        <g>
          <rect x={0} y={0} width={w} height={h} rx={4} fill={fill} stroke={stroke} strokeWidth={sw} />
          <text x={w/2} y={h/2-3} textAnchor="middle" fontSize={10} fill={stroke} fontWeight={700} style={{pointerEvents:'none'}}>Cache</text>
          <text x={w/2} y={h/2+10} textAnchor="middle" fontSize={8} fill={stroke} opacity={0.65} style={{pointerEvents:'none'}}>Redis</text>
        </g>
      );
    case 'queue':
      return (
        <g>
          <rect x={0} y={h*0.18} width={w*0.82} height={h*0.64} rx={4} fill={fill} stroke={stroke} strokeWidth={sw} />
          {[0.32,0.5,0.68].map(f => (
            <rect key={f} x={w*0.12} y={h*f-5} width={w*0.58} height={9} rx={2} fill={stroke} fillOpacity={0.25} />
          ))}
          <text x={w*0.41} y={h*0.94} textAnchor="middle" fontSize={8} fill={stroke} style={{pointerEvents:'none'}}>Queue</text>
        </g>
      );
    case 'auth':
      return (
        <g>
          <rect x={0} y={0} width={w} height={h} rx={6} fill={fill} stroke={stroke} strokeWidth={sw} />
          <text x={w/2} y={h/2-3} textAnchor="middle" fontSize={10} fill={stroke} fontWeight={700} style={{pointerEvents:'none'}}>Auth</text>
          <text x={w/2} y={h/2+10} textAnchor="middle" fontSize={8} fill={stroke} opacity={0.65} style={{pointerEvents:'none'}}>Service</text>
        </g>
      );
    case 'service':
      return (
        <g>
          <rect x={0} y={0} width={w} height={h} rx={4} fill={fill} stroke={stroke} strokeWidth={sw} />
          <text x={w/2} y={h/2+4} textAnchor="middle" fontSize={11} fill={stroke} fontWeight={600} style={{pointerEvents:'none'}}>Service</text>
        </g>
      );
    default:
      return <rect x={0} y={0} width={w} height={h} fill={fill} stroke={stroke} strokeWidth={1.5} />;
  }
}

// Resize handle positions
const HANDLE_DIRS = ['nw','n','ne','e','se','s','sw','w'];
function handlePos(dir, w, h) {
  const m = { nw:[0,0], n:[w/2,0], ne:[w,0], e:[w,h/2], se:[w,h], s:[w/2,h], sw:[0,h], w:[0,h/2] };
  return m[dir];
}
const HANDLE_CUR = { nw:'nw-resize', n:'n-resize', ne:'ne-resize', e:'e-resize', se:'se-resize', s:'s-resize', sw:'sw-resize', w:'w-resize' };

// ─────────────────────────────────────────────────────────────────────────────
// Main component
// ─────────────────────────────────────────────────────────────────────────────
export default function WhiteboardCanvas({ board, user, member, allMembers, onBack, onConvertToTask }) {
  const [elements,    setElements]    = useState([]);
  const [selected,    setSelected]    = useState(new Set());
  const [pan,         setPan]         = useState({ x: 80, y: 60 });
  const [zoom,        setZoom]        = useState(1);
  const [tool,        setTool]        = useState('select');
  const [drawing,     setDrawing]     = useState(null);
  const [connDraw,    setConnDraw]    = useState(null);
  const [editing,     setEditing]     = useState(null);
  const [editText,    setEditText]    = useState('');
  const [hovEl,       setHovEl]       = useState(null);
  const [rubberBand,  setRubberBand]  = useState(null);
  const [cursors,     setCursors]     = useState({});
  const [history,     setHistory]     = useState([[]]);
  const [histIdx,     setHistIdx]     = useState(0);
  const [labelEdit,   setLabelEdit]   = useState(null);
  const [snapOn,      setSnapOn]      = useState(true);
  const [showGrid,    setShowGrid]    = useState(true);
  const [fillColor,   setFillColor]   = useState('#ffffff');
  const [strokeColor, setStrokeColor] = useState('#334155');

  const svgRef     = useRef(null);
  const dragRef    = useRef(null);
  const panRef     = useRef(pan);
  const zoomRef    = useRef(zoom);
  const toolRef    = useRef(tool);
  const elemRef    = useRef(elements);
  const selRef     = useRef(selected);
  const connDrRef  = useRef(connDraw);
  const snapRef    = useRef(snapOn);
  const tickRef      = useRef(0);
  const chanRef      = useRef(null);
  const lastClickRef = useRef({ x: 200, y: 200 }); // last canvas click position

  useEffect(() => { panRef.current  = pan;       }, [pan]);
  useEffect(() => { zoomRef.current = zoom;      }, [zoom]);
  useEffect(() => { toolRef.current = tool;      }, [tool]);
  useEffect(() => { elemRef.current = elements;  }, [elements]);
  useEffect(() => { selRef.current  = selected;  }, [selected]);
  useEffect(() => { connDrRef.current= connDraw; }, [connDraw]);
  useEffect(() => { snapRef.current = snapOn;    }, [snapOn]);

  const elemMap = useMemo(() => {
    const m = {};
    elements.forEach(el => { m[el.id] = el; });
    return m;
  }, [elements]);

  // ── DB ────────────────────────────────────────────────
  function dbToEl(row) {
    const c = row.content || {};
    return {
      id: row.id, type: row.type,
      x: row.x, y: row.y, w: row.w, h: row.h,
      fill: row.fill || '#ffffff',
      stroke: c.stroke || '#334155',
      label: c.label || '',
      fontSize: c.fontSize || 13,
      connType: c.connType,
      fromId: c.fromId, toId: c.toId,
      fromPort: c.fromPort, toPort: c.toPort,
      startPt: c.startPt, endPt: c.endPt,
      connLabel: c.connLabel || '',
      branchLabel: c.branchLabel || '',
      zIndex: c.zIndex || 0,
      groupId: c.groupId,
    };
  }

  function elToDb(el) {
    return {
      id: el.id, board_id: board.id,
      type: el.type, x: el.x, y: el.y, w: el.w, h: el.h,
      fill: el.fill,
      content: {
        stroke: el.stroke, label: el.label, fontSize: el.fontSize,
        connType: el.connType,
        fromId: el.fromId, toId: el.toId,
        fromPort: el.fromPort, toPort: el.toPort,
        startPt: el.startPt, endPt: el.endPt,
        connLabel: el.connLabel, branchLabel: el.branchLabel,
        zIndex: el.zIndex, groupId: el.groupId,
      },
      created_by: user?.id,
    };
  }

  const saveEl = useCallback(async (el) => {
    await supabase.from('whiteboard_elements').upsert(elToDb(el));
  }, [board?.id, user?.id]);

  const deleteElDb = useCallback(async (id) => {
    await supabase.from('whiteboard_elements').delete().eq('id', id);
  }, []);

  // ── Load ─────────────────────────────────────────────
  useEffect(() => {
    if (!board?.id) return;
    supabase.from('whiteboard_elements').select('*').eq('board_id', board.id).then(({ data }) => {
      if (data) {
        const els = data.map(dbToEl);
        setElements(els); setHistory([els]); setHistIdx(0);
        // Auto-fit after a frame so the SVG has its dimensions
        const shapes = els.filter(e => e.type !== 'connector');
        if (shapes.length > 0) {
          requestAnimationFrame(() => {
            const svg = svgRef.current;
            if (!svg) return;
            const { width, height } = svg.getBoundingClientRect();
            const minX = Math.min(...shapes.map(e => e.x));
            const minY = Math.min(...shapes.map(e => e.y));
            const maxX = Math.max(...shapes.map(e => e.x + e.w));
            const maxY = Math.max(...shapes.map(e => e.y + e.h));
            const pad = 80;
            const z = Math.min(5, Math.min(
              (width  - pad * 2) / Math.max(maxX - minX, 1),
              (height - pad * 2) / Math.max(maxY - minY, 1)
            ));
            const z2 = Math.max(0.05, Math.min(z, 1.5));
            setPan({ x: pad - minX * z2, y: pad - minY * z2 });
            setZoom(z2);
          });
        }
      }
    });
  }, [board?.id]);

  // ── Realtime ─────────────────────────────────────────
  useEffect(() => {
    if (!board?.id) return;
    const ch = supabase.channel(`wb-${board.id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'whiteboard_elements', filter: `board_id=eq.${board.id}` }, ({ new: row }) => {
        setElements(prev => prev.find(e => e.id === row.id) ? prev : [...prev, dbToEl(row)]);
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'whiteboard_elements', filter: `board_id=eq.${board.id}` }, ({ new: row }) => {
        setElements(prev => prev.map(e => e.id === row.id ? dbToEl(row) : e));
      })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'whiteboard_elements', filter: `board_id=eq.${board.id}` }, ({ old: row }) => {
        setElements(prev => prev.filter(e => e.id !== row.id));
      })
      .on('broadcast', { event: 'cursor' }, ({ payload }) => {
        if (payload.uid === user?.id) return;
        setCursors(prev => ({ ...prev, [payload.uid]: { ...payload, ts: Date.now() } }));
      })
      .subscribe();
    chanRef.current = ch;
    return () => { supabase.removeChannel(ch); };
  }, [board?.id, user?.id]);

  useEffect(() => {
    const t = setInterval(() => {
      const now = Date.now();
      setCursors(prev => {
        const n = { ...prev };
        let changed = false;
        for (const k in n) { if (now - n[k].ts > 5000) { delete n[k]; changed = true; } }
        return changed ? n : prev;
      });
    }, 2000);
    return () => clearInterval(t);
  }, []);

  // ── History ───────────────────────────────────────────
  const pushHistory = useCallback((els) => {
    setHistory(prev => [...prev.slice(0, histIdx + 1), els].slice(-80));
    setHistIdx(prev => Math.min(prev + 1, 79));
  }, [histIdx]);

  const undo = useCallback(() => {
    setHistIdx(prev => {
      const ni = Math.max(0, prev - 1);
      setHistory(h => { setElements(h[ni] || []); return h; });
      return ni;
    });
  }, []);

  const redo = useCallback(() => {
    setHistIdx(prev => {
      setHistory(h => {
        const ni = Math.min(h.length - 1, prev + 1);
        setElements(h[ni] || []);
        return h;
      });
      return prev;
    });
  }, []);

  // ── Coords ───────────────────────────────────────────
  function svgPt(cx, cy) {
    const r = svgRef.current?.getBoundingClientRect();
    if (!r) return { x: 0, y: 0 };
    return {
      x: (cx - r.left - panRef.current.x) / zoomRef.current,
      y: (cy - r.top  - panRef.current.y) / zoomRef.current,
    };
  }

  function hitTest(x, y) {
    for (let i = elemRef.current.length - 1; i >= 0; i--) {
      const el = elemRef.current[i];
      if (el.type === 'connector') continue;
      if (x >= el.x && x <= el.x + el.w && y >= el.y && y <= el.y + el.h) return el.id;
    }
    return null;
  }

  function portHit(x, y) {
    const thr = 14 / zoomRef.current;
    for (const el of elemRef.current) {
      if (el.type === 'connector') continue;
      const ports = elPorts(el);
      for (const [k, p] of Object.entries(ports)) {
        if (Math.hypot(p.x - x, p.y - y) < thr) return { elId: el.id, port: k, x: p.x, y: p.y };
      }
    }
    return null;
  }

  // ── Wheel zoom ───────────────────────────────────────
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const onWheel = (e) => {
      e.preventDefault();
      const r = svg.getBoundingClientRect();
      const mx = e.clientX - r.left, my = e.clientY - r.top;
      const factor = e.deltaY < 0 ? 1.12 : 0.88;
      const newZ = Math.max(MIN_Z, Math.min(MAX_Z, zoomRef.current * factor));
      const scale = newZ / zoomRef.current;
      setPan(p => ({ x: mx - (mx - p.x) * scale, y: my - (my - p.y) * scale }));
      setZoom(newZ);
    };
    svg.addEventListener('wheel', onWheel, { passive: false });
    return () => svg.removeEventListener('wheel', onWheel);
  }, []);

  // ── Mouse down ───────────────────────────────────────
  function onMouseDown(e) {
    if (e.button === 1 || (e.button === 0 && e.altKey)) {
      dragRef.current = { type: 'pan', sx: e.clientX, sy: e.clientY, sp: { ...panRef.current } };
      return;
    }
    if (e.button !== 0) return;
    const { x, y } = svgPt(e.clientX, e.clientY);
    lastClickRef.current = { x, y }; // track for template placement
    const t = toolRef.current;

    if (t === 'conn-elbow' || t === 'conn-straight' || t === 'conn-curved') {
      const ctype = t === 'conn-curved' ? 'curved' : t === 'conn-straight' ? 'straight' : 'elbow';
      const port = portHit(x, y);
      setConnDraw(port
        ? { fromId: port.elId, fromPort: port.port, startPt: { x: port.x, y: port.y }, endPt: { x: port.x, y: port.y }, connType: ctype }
        : { fromId: null, fromPort: null, startPt: { x, y }, endPt: { x, y }, connType: ctype }
      );
      return;
    }

    if (t === 'pan') {
      dragRef.current = { type: 'pan', sx: e.clientX, sy: e.clientY, sp: { ...panRef.current } };
      return;
    }

    const hitId = hitTest(x, y);

    if (t === 'select') {
      if (hitId) {
        if (e.shiftKey) {
          setSelected(prev => { const n = new Set(prev); n.has(hitId) ? n.delete(hitId) : n.add(hitId); return n; });
        } else if (!selRef.current.has(hitId)) {
          setSelected(new Set([hitId]));
        }
        const ids = e.shiftKey ? [...selRef.current, hitId] : (selRef.current.has(hitId) ? [...selRef.current] : [hitId]);
        const startPositions = {};
        ids.forEach(id => { const el = elemRef.current.find(e => e.id === id); if (el) startPositions[id] = { x: el.x, y: el.y }; });
        dragRef.current = { type: 'move', sx: x, sy: y, startPositions };
      } else {
        if (!e.shiftKey) setSelected(new Set());
        dragRef.current = { type: 'rubber', sx: x, sy: y };
        setRubberBand({ x0: x, y0: y, x1: x, y1: y });
      }
      return;
    }

    if (SHAPE_DEFAULTS[t]) {
      dragRef.current = { type: 'draw', sx: x, sy: y };
      setDrawing({ x, y, w: 0, h: 0 });
    }
  }

  // ── Mouse move ───────────────────────────────────────
  function onMouseMove(e) {
    const { x, y } = svgPt(e.clientX, e.clientY);
    const dr = dragRef.current;

    const now = Date.now();
    if (now - tickRef.current > 60 && chanRef.current) {
      tickRef.current = now;
      chanRef.current.send({ type: 'broadcast', event: 'cursor', payload: { uid: user?.id, name: member?.name || user?.email?.split('@')[0] || 'User', x, y } });
    }

    setHovEl(hitTest(x, y));

    if (!dr && !connDrRef.current) return;

    if (dr?.type === 'pan') {
      setPan({ x: dr.sp.x + e.clientX - dr.sx, y: dr.sp.y + e.clientY - dr.sy });
      return;
    }
    if (dr?.type === 'move') {
      const dx = x - dr.sx, dy = y - dr.sy;
      setElements(prev => prev.map(el => {
        if (!dr.startPositions[el.id]) return el;
        const nx = dr.startPositions[el.id].x + dx;
        const ny = dr.startPositions[el.id].y + dy;
        return { ...el, x: snapRef.current ? snap(nx) : nx, y: snapRef.current ? snap(ny) : ny };
      }));
      return;
    }
    if (dr?.type === 'draw') {
      const rx = Math.min(dr.sx, x), ry = Math.min(dr.sy, y);
      setDrawing({ x: rx, y: ry, w: Math.abs(x - dr.sx), h: Math.abs(y - dr.sy) });
      return;
    }
    if (dr?.type === 'rubber') {
      setRubberBand({ x0: dr.sx, y0: dr.sy, x1: x, y1: y });
      const minX = Math.min(dr.sx, x), maxX = Math.max(dr.sx, x);
      const minY = Math.min(dr.sy, y), maxY = Math.max(dr.sy, y);
      setSelected(new Set(elemRef.current.filter(el => el.type !== 'connector' && el.x >= minX && el.y >= minY && el.x + el.w <= maxX && el.y + el.h <= maxY).map(el => el.id)));
      return;
    }
    if (dr?.type === 'resize') {
      const { elId, dir, ox, oy, ow, oh, sx: rsx, sy: rsy } = dr;
      const ddx = x - rsx, ddy = y - rsy;
      setElements(prev => prev.map(el => {
        if (el.id !== elId) return el;
        let nx = ox, ny = oy, nw = ow, nh = oh;
        if (dir.includes('e')) nw = Math.max(40, ow + ddx);
        if (dir.includes('s')) nh = Math.max(20, oh + ddy);
        if (dir.includes('w')) { nw = Math.max(40, ow - ddx); nx = ox + ddx; }
        if (dir.includes('n')) { nh = Math.max(20, oh - ddy); ny = oy + ddy; }
        return { ...el, x: snapRef.current ? snap(nx) : nx, y: snapRef.current ? snap(ny) : ny, w: snapRef.current ? snap(nw) : nw, h: snapRef.current ? snap(nh) : nh };
      }));
      return;
    }

    if (connDrRef.current) {
      const port = portHit(x, y);
      const cd = connDrRef.current;
      if (port && port.elId !== cd.fromId) {
        setConnDraw(prev => prev ? { ...prev, endPt: { x: port.x, y: port.y }, toId: port.elId, toPort: port.port } : prev);
      } else {
        setConnDraw(prev => prev ? { ...prev, endPt: { x, y }, toId: null, toPort: null } : prev);
      }
    }
  }

  // ── Mouse up ─────────────────────────────────────────
  function onMouseUp(e) {
    const dr = dragRef.current;
    const { x, y } = svgPt(e.clientX, e.clientY);

    if (dr?.type === 'move') {
      elemRef.current.filter(el => dr.startPositions[el.id]).forEach(saveEl);
      pushHistory([...elemRef.current]);
    }
    if (dr?.type === 'draw') {
      const t = toolRef.current;
      const def = SHAPE_DEFAULTS[t] || { w: 160, h: 70 };
      let { x: rx, y: ry, w: rw, h: rh } = drawing || {};
      if (!rw || rw < 20 || !rh || rh < 20) { rw = def.w; rh = def.h; rx = x - rw / 2; ry = y - rh / 2; }
      addShape(t, rx + rw / 2, ry + rh / 2, snap(Math.max(rw, 40)), snap(Math.max(rh, 20)));
      setDrawing(null);
    }
    if (dr?.type === 'resize') {
      const el = elemRef.current.find(e => e.id === dr.elId);
      if (el) saveEl(el);
      pushHistory([...elemRef.current]);
    }
    if (dr?.type === 'rubber') setRubberBand(null);
    dragRef.current = null;

    if (connDrRef.current) {
      const cd = connDrRef.current;
      if (cd.toId) {
        const conn = {
          id: crypto.randomUUID(), type: 'connector',
          x: 0, y: 0, w: 0, h: 0, fill: 'none',
          stroke: strokeColor,
          label: '',
          connType: cd.connType || 'elbow',
          fromId: cd.fromId, fromPort: cd.fromPort,
          toId: cd.toId, toPort: cd.toPort,
          startPt: cd.startPt, endPt: cd.endPt,
          connLabel: '', branchLabel: '',
          zIndex: elemRef.current.length,
        };
        const newEls = [...elemRef.current, conn];
        setElements(newEls); pushHistory(newEls); saveEl(conn);
        setSelected(new Set([conn.id]));
      }
      setConnDraw(null);
    }
  }

  // ── Double click ─────────────────────────────────────
  function onDblClick(e) {
    const { x, y } = svgPt(e.clientX, e.clientY);
    const hitId = hitTest(x, y);
    if (hitId) {
      const el = elemRef.current.find(el => el.id === hitId);
      setEditing(hitId); setEditText(el?.label ?? '');
      return;
    }
    for (const conn of elemRef.current.filter(e => e.type === 'connector')) {
      const { from, to } = connPath(conn, elemMap);
      const mid = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
      if (Math.hypot(mid.x - x, mid.y - y) < 20 / zoomRef.current) {
        setLabelEdit({ connId: conn.id }); return;
      }
    }
  }

  // ── Keyboard ─────────────────────────────────────────
  useEffect(() => {
    const onKey = (e) => {
      if (editing || labelEdit) return;
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

      if (e.key === 'Delete' || e.key === 'Backspace') {
        const ids = [...selRef.current];
        if (!ids.length) return;
        ids.forEach(id => deleteElDb(id));
        const newEls = elemRef.current.filter(el => !ids.includes(el.id));
        setElements(newEls); setSelected(new Set()); pushHistory(newEls);
      }
      if (e.key === 'Escape') { setSelected(new Set()); setConnDraw(null); setEditing(null); setLabelEdit(null); setTool('select'); }
      if (e.ctrlKey || e.metaKey) {
        if (e.key === 'z') { e.preventDefault(); undo(); }
        if (e.key === 'y') { e.preventDefault(); redo(); }
        if (e.key === 'a') { e.preventDefault(); setSelected(new Set(elemRef.current.filter(el => el.type !== 'connector').map(el => el.id))); }
        if (e.key === 'd') { e.preventDefault(); duplicateSelected(); }
        if (e.key === 'g') { e.preventDefault(); groupSelected(); }
      }
      const shortcuts = { v:'select', r:'rect', o:'circle', t:'text', c:'conn-elbow', s:'conn-straight', f:'conn-curved', d:'diamond', h:'hexagon', p:'pan' };
      if (!e.ctrlKey && !e.metaKey && shortcuts[e.key]) { e.preventDefault(); setTool(shortcuts[e.key]); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [editing, labelEdit, undo, redo]);

  // ── Shape factory ────────────────────────────────────
  function addShape(type, cx, cy, w, h) {
    const def = SHAPE_DEFAULTS[type] || { w: 160, h: 70, fill: '#ffffff', stroke: '#334155' };
    const el = {
      id: crypto.randomUUID(), type,
      x: snapOn ? snap(cx - (w || def.w) / 2) : cx - (w || def.w) / 2,
      y: snapOn ? snap(cy - (h || def.h) / 2) : cy - (h || def.h) / 2,
      w: w || def.w, h: h || def.h,
      fill: type === 'text' ? 'transparent' : (fillColor !== '#ffffff' ? fillColor : def.fill),
      stroke: strokeColor !== '#334155' ? strokeColor : def.stroke,
      label: type === 'decision' ? 'Decision?' : type === 'container' ? 'Group' : type === 'swimlane' ? 'Lane' : '',
      fontSize: 13, zIndex: elemRef.current.length,
    };
    const newEls = [...elemRef.current, el];
    setElements(newEls); pushHistory(newEls); saveEl(el);
    setSelected(new Set([el.id])); setTool('select');
    return el;
  }

  // ── Alignment ────────────────────────────────────────
  function align(dir) {
    const ids = [...selRef.current];
    const els = elemRef.current.filter(e => ids.includes(e.id) && e.type !== 'connector');
    if (els.length < 2) return;
    let ref;
    if (dir === 'left')    ref = Math.min(...els.map(e => e.x));
    if (dir === 'right')   ref = Math.max(...els.map(e => e.x + e.w));
    if (dir === 'top')     ref = Math.min(...els.map(e => e.y));
    if (dir === 'bottom')  ref = Math.max(...els.map(e => e.y + e.h));
    if (dir === 'centerH') ref = els.reduce((s,e) => s + e.x + e.w/2, 0) / els.length;
    if (dir === 'centerV') ref = els.reduce((s,e) => s + e.y + e.h/2, 0) / els.length;
    const updated = elemRef.current.map(el => {
      if (!ids.includes(el.id)) return el;
      switch(dir) {
        case 'left':    return { ...el, x: ref };
        case 'right':   return { ...el, x: ref - el.w };
        case 'top':     return { ...el, y: ref };
        case 'bottom':  return { ...el, y: ref - el.h };
        case 'centerH': return { ...el, x: ref - el.w / 2 };
        case 'centerV': return { ...el, y: ref - el.h / 2 };
        default: return el;
      }
    });
    setElements(updated);
    updated.filter(el => ids.includes(el.id)).forEach(saveEl);
    pushHistory(updated);
  }

  function distributeH() {
    const ids = [...selRef.current];
    const els = elemRef.current.filter(e => ids.includes(e.id) && e.type !== 'connector').sort((a,b) => a.x - b.x);
    if (els.length < 3) return;
    const totalW = els.reduce((s, e) => s + e.w, 0);
    const span = els[els.length-1].x + els[els.length-1].w - els[0].x;
    const gap = (span - totalW) / (els.length - 1);
    let cx = els[0].x + els[0].w + gap;
    const positions = {};
    els.slice(1).forEach((el, i) => { positions[el.id] = cx; cx += el.w + gap; });
    const updated = elemRef.current.map(el => positions[el.id] !== undefined ? { ...el, x: positions[el.id] } : el);
    setElements(updated);
    updated.filter(el => ids.includes(el.id)).forEach(saveEl);
    pushHistory(updated);
  }

  function groupSelected() {
    const ids = [...selRef.current];
    if (ids.length < 2) return;
    const gid = crypto.randomUUID();
    const updated = elemRef.current.map(el => ids.includes(el.id) ? { ...el, groupId: gid } : el);
    setElements(updated);
    updated.filter(el => ids.includes(el.id)).forEach(saveEl);
  }

  function duplicateSelected() {
    const ids = [...selRef.current];
    const clones = elemRef.current.filter(el => ids.includes(el.id)).map(el => ({ ...el, id: crypto.randomUUID(), x: el.x + 24, y: el.y + 24 }));
    const newEls = [...elemRef.current, ...clones];
    setElements(newEls); clones.forEach(saveEl); setSelected(new Set(clones.map(e => e.id))); pushHistory(newEls);
  }

  function convertToTask() {
    const ids = [...selRef.current];
    const el = elemRef.current.find(e => ids.includes(e.id) && e.type !== 'connector');
    if (el && onConvertToTask) onConvertToTask({ title: el.label || 'Whiteboard task', source: 'whiteboard' });
  }

  function commitEdit() {
    if (!editing) return;
    const el = elemRef.current.find(e => e.id === editing);
    if (el) { const u = { ...el, label: editText }; setElements(prev => prev.map(e => e.id === editing ? u : e)); saveEl(u); }
    setEditing(null);
  }

  function applyFill(c) {
    setFillColor(c);
    const ids = [...selRef.current];
    if (!ids.length) return;
    const updated = elemRef.current.map(el => ids.includes(el.id) ? { ...el, fill: c } : el);
    setElements(updated);
    updated.filter(el => ids.includes(el.id)).forEach(saveEl);
  }

  function applyStroke(c) {
    setStrokeColor(c);
    const ids = [...selRef.current];
    if (!ids.length) return;
    const updated = elemRef.current.map(el => ids.includes(el.id) ? { ...el, stroke: c } : el);
    setElements(updated);
    updated.filter(el => ids.includes(el.id)).forEach(saveEl);
  }

  function fitScreen() {
    const shapes = elemRef.current.filter(e => e.type !== 'connector');
    if (!shapes.length) { setPan({ x: 80, y: 60 }); setZoom(1); return; }
    const svg = svgRef.current;
    if (!svg) return;
    const { width, height } = svg.getBoundingClientRect();
    const minX = Math.min(...shapes.map(e => e.x));
    const minY = Math.min(...shapes.map(e => e.y));
    const maxX = Math.max(...shapes.map(e => e.x + e.w));
    const maxY = Math.max(...shapes.map(e => e.y + e.h));
    const pad = 80;
    const z = Math.min(MAX_Z, Math.min((width - pad*2) / (maxX - minX || 1), (height - pad*2) / (maxY - minY || 1)));
    const z2 = Math.max(MIN_Z, Math.min(z, 1.5));
    setPan({ x: pad - minX * z2, y: pad - minY * z2 }); setZoom(z2);
  }

  function autoLayout() {
    const shapes = elemRef.current.filter(e => e.type !== 'connector');
    const conns  = elemRef.current.filter(e => e.type === 'connector');
    if (!shapes.length) return;
    const inDeg = {};
    shapes.forEach(s => { inDeg[s.id] = 0; });
    conns.forEach(c => { if (c.toId && inDeg[c.toId] !== undefined) inDeg[c.toId]++; });
    const queue = shapes.filter(s => inDeg[s.id] === 0).slice();
    const order = [], visited = new Set();
    while (queue.length) {
      const n = queue.shift();
      if (visited.has(n.id)) continue;
      visited.add(n.id); order.push(n);
      conns.filter(c => c.fromId === n.id).forEach(c => {
        const child = shapes.find(s => s.id === c.toId);
        if (child && !visited.has(child.id)) { inDeg[child.id]--; if (inDeg[child.id] <= 0) queue.push(child); }
      });
    }
    shapes.filter(s => !visited.has(s.id)).forEach(s => order.push(s));
    const col = {}; order.forEach(s => { col[s.id] = 0; });
    order.forEach(s => {
      conns.filter(c => c.fromId === s.id).forEach(c => {
        if (c.toId && col[c.toId] !== undefined) col[c.toId] = Math.max(col[c.toId], col[s.id] + 1);
      });
    });
    const byCol = {};
    order.forEach(s => { const c = col[s.id]; if (!byCol[c]) byCol[c] = []; byCol[c].push(s); });
    const updated = elemRef.current.map(el => {
      if (el.type === 'connector') return el;
      const c = col[el.id] || 0;
      const row = byCol[c]?.indexOf(el) ?? 0;
      return { ...el, x: 80 + c * 220, y: 80 + row * 120 };
    });
    setElements(updated); updated.forEach(saveEl); pushHistory(updated);
  }

  function applyTemplate(name) {
    // Origin = last place user clicked on the canvas
    const ox = lastClickRef.current.x;
    const oy = lastClickRef.current.y;
    const o = (x, y) => ({ x: ox + x, y: oy + y }); // offset helper

    const base = [];
    if (name === 'flow') {
      const [a,b,c,d] = [0,1,2,3].map(() => crypto.randomUUID());
      base.push(
        { id:a, type:'rounded',  ...o(0,   0),  w:140, h:60,  fill:'#dbeafe', stroke:'#2563eb', label:'Start',     fontSize:13 },
        { id:b, type:'rect',     ...o(0, 140),  w:140, h:60,  fill:'#ffffff', stroke:'#334155', label:'Process',   fontSize:13 },
        { id:c, type:'decision', ...o(0, 280),  w:140, h:90,  fill:'#fef9c3', stroke:'#ca8a04', label:'Decision?', fontSize:13 },
        { id:d, type:'rounded',  ...o(0, 460),  w:140, h:60,  fill:'#dcfce7', stroke:'#16a34a', label:'End',       fontSize:13 },
        { id:crypto.randomUUID(), type:'connector', x:0,y:0,w:0,h:0, fill:'none', stroke:'#334155', connType:'elbow', fromId:a, fromPort:'S', toId:b, toPort:'N', connLabel:'',    branchLabel:'' },
        { id:crypto.randomUUID(), type:'connector', x:0,y:0,w:0,h:0, fill:'none', stroke:'#334155', connType:'elbow', fromId:b, fromPort:'S', toId:c, toPort:'N', connLabel:'',    branchLabel:'' },
        { id:crypto.randomUUID(), type:'connector', x:0,y:0,w:0,h:0, fill:'none', stroke:'#16a34a', connType:'elbow', fromId:c, fromPort:'S', toId:d, toPort:'N', connLabel:'Yes', branchLabel:'' },
      );
    } else if (name === 'system') {
      const [cl,api,db,cache,q] = [0,1,2,3,4].map(() => crypto.randomUUID());
      base.push(
        { id:cl,    type:'rounded', ...o( 80,   0), w:140, h:60,  fill:'#f1f5f9', stroke:'#334155', label:'Client',  fontSize:13 },
        { id:api,   type:'api',     ...o( 75, 140), w:150, h:65,  fill:'#ede9fe', stroke:'#7c3aed', label:'',        fontSize:13 },
        { id:db,    type:'db',      ...o(-80, 300), w: 90, h:110, fill:'#dbeafe', stroke:'#2563eb', label:'',        fontSize:13 },
        { id:cache, type:'cache',   ...o( 95, 300), w:110, h:65,  fill:'#fef3c7', stroke:'#d97706', label:'',        fontSize:13 },
        { id:q,     type:'queue',   ...o(270, 300), w:140, h:75,  fill:'#fce7f3', stroke:'#db2777', label:'',        fontSize:13 },
        { id:crypto.randomUUID(), type:'connector', x:0,y:0,w:0,h:0, fill:'none', stroke:'#334155', connType:'elbow', fromId:cl,  fromPort:'S', toId:api,   toPort:'N', connLabel:'HTTP',    branchLabel:'' },
        { id:crypto.randomUUID(), type:'connector', x:0,y:0,w:0,h:0, fill:'none', stroke:'#2563eb', connType:'elbow', fromId:api, fromPort:'S', toId:db,    toPort:'N', connLabel:'SQL',     branchLabel:'' },
        { id:crypto.randomUUID(), type:'connector', x:0,y:0,w:0,h:0, fill:'none', stroke:'#d97706', connType:'elbow', fromId:api, fromPort:'S', toId:cache, toPort:'N', connLabel:'read',    branchLabel:'' },
        { id:crypto.randomUUID(), type:'connector', x:0,y:0,w:0,h:0, fill:'none', stroke:'#db2777', connType:'elbow', fromId:api, fromPort:'E', toId:q,     toPort:'W', connLabel:'enqueue', branchLabel:'' },
      );
    }
    if (!base.length) return;
    const newEls = [...elemRef.current, ...base];
    setElements(newEls); base.forEach(saveEl); pushHistory(newEls);
  }

  // ─────────────────────────────────────────────────────
  // Render
  // ─────────────────────────────────────────────────────
  const sel        = selected;
  const shapes     = elements.filter(e => e.type !== 'connector');
  const connectors = elements.filter(e => e.type === 'connector');
  const svgCursor  = tool === 'pan' ? 'grab' : tool === 'select' ? 'default' : 'crosshair';

  const toolGroups = [
    { label: 'Tools', items: [
      { key: 'select',       icon: <IcCursor />,        tip: 'Select (V)' },
      { key: 'pan',          icon: <IcHand />,          tip: 'Pan (P)' },
    ]},
    { label: 'Shapes', items: [
      { key: 'rect',          icon: <IcRect />,          tip: 'Rectangle (R)' },
      { key: 'rounded',       icon: <IcRounded />,       tip: 'Rounded Rect' },
      { key: 'circle',        icon: <IcCircle />,        tip: 'Circle (O)' },
      { key: 'diamond',       icon: <IcDiamond />,       tip: 'Diamond (D)' },
      { key: 'decision',      icon: <IcDecision />,      tip: 'Decision Node' },
      { key: 'parallelogram', icon: <IcParallel />,      tip: 'Parallelogram' },
      { key: 'cylinder',      icon: <IcCylinder />,      tip: 'Cylinder' },
      { key: 'cloud',         icon: <IcCloud />,         tip: 'Cloud' },
      { key: 'hexagon',       icon: <IcHex />,           tip: 'Hexagon (H)' },
      { key: 'text',          icon: <IcText />,          tip: 'Text (T)' },
      { key: 'container',     icon: <IcContainer />,     tip: 'Container' },
      { key: 'swimlane',      icon: <IcSwimlane />,      tip: 'Swimlane' },
    ]},
    { label: 'Connect', items: [
      { key: 'conn-elbow',    icon: <IcElbow />,         tip: 'Elbow (C)' },
      { key: 'conn-straight', icon: <IcStraight />,      tip: 'Straight (S)' },
      { key: 'conn-curved',   icon: <IcCurved />,        tip: 'Curved (F)' },
    ]},
    { label: 'System', items: [
      { key: 'api',    icon: <IcLbl label="API" />, tip: 'API Gateway' },
      { key: 'db',     icon: <IcLbl label="DB" />,  tip: 'Database' },
      { key: 'cache',  icon: <IcLbl label="$" />,   tip: 'Cache' },
      { key: 'queue',  icon: <IcLbl label="Q" />,   tip: 'Queue' },
      { key: 'auth',   icon: <IcLbl label="🔑" />,  tip: 'Auth Service' },
      { key: 'service',icon: <IcLbl label="⚙" />,   tip: 'Service' },
    ]},
  ];

  return (
    <div className="wb-wrap" onMouseMove={onMouseMove} onMouseUp={onMouseUp}>
      {/* ── Left Sidebar ── */}
      <aside className="wb-sidebar">
        <div className="wb-sidebar-top">
          <button className="wb-back-btn" onClick={onBack}>← Boards</button>
          <div className="wb-sidebar-name" title={board?.name}>{board?.name}</div>
        </div>

        <div className="wb-sidebar-scroll">
          {toolGroups.map(grp => (
            <div key={grp.label} className="wb-tgroup">
              <div className="wb-tgroup-label">{grp.label}</div>
              {grp.items.map(item => (
                <button key={item.key} title={item.tip}
                  className={`wb-tbtn${tool === item.key ? ' active' : ''}`}
                  onClick={() => setTool(item.key)}>
                  <span className="wb-tbtn-icon">{item.icon}</span>
                  <span className="wb-tbtn-text">{item.tip.split(' (')[0]}</span>
                </button>
              ))}
            </div>
          ))}

          <div className="wb-tgroup">
            <div className="wb-tgroup-label">Fill</div>
            <div className="wb-color-row">
              {FILL_COLORS.map(c => (
                <button key={c} className={`wb-cdot${fillColor === c ? ' active' : ''}`}
                  style={{ background: c, border: c === '#ffffff' ? '1.5px solid #cbd5e1' : `1.5px solid ${c}` }}
                  onClick={() => applyFill(c)} />
              ))}
            </div>
          </div>

          <div className="wb-tgroup">
            <div className="wb-tgroup-label">Stroke</div>
            <div className="wb-color-row">
              {STROKE_COLORS.map(c => (
                <button key={c} className={`wb-cdot${strokeColor === c ? ' active' : ''}`}
                  style={{ background: c }}
                  onClick={() => applyStroke(c)} />
              ))}
            </div>
          </div>

          {sel.size >= 2 && (
            <div className="wb-tgroup">
              <div className="wb-tgroup-label">Align</div>
              <div className="wb-align-grid">
                {[['left','⬅'],['centerH','↔'],['right','➡'],['top','⬆'],['centerV','↕'],['bottom','⬇']].map(([d,ic]) => (
                  <button key={d} className="wb-align-btn" title={`Align ${d}`} onClick={() => align(d)}>{ic}</button>
                ))}
                <button className="wb-align-btn wb-align-wide" title="Distribute horizontally" onClick={distributeH}>⇔ Distribute</button>
              </div>
            </div>
          )}

          {sel.size >= 1 && (
            <div className="wb-tgroup">
              <div className="wb-tgroup-label">Selection</div>
              <button className="wb-action-btn" onClick={duplicateSelected}>Duplicate</button>
              {sel.size >= 2 && <button className="wb-action-btn" onClick={groupSelected}>Group</button>}
              {onConvertToTask && <button className="wb-action-btn" onClick={convertToTask}>→ Task</button>}
            </div>
          )}

          <div className="wb-tgroup">
            <div className="wb-tgroup-label">Templates</div>
            <button className="wb-action-btn" onClick={() => applyTemplate('flow')}>Flowchart</button>
            <button className="wb-action-btn" onClick={() => applyTemplate('system')}>System Design</button>
          </div>

          <div className="wb-tgroup">
            <div className="wb-tgroup-label">View</div>
            <button className="wb-action-btn" onClick={fitScreen}>Fit Screen</button>
            <button className="wb-action-btn" onClick={autoLayout}>Auto Layout</button>
            <label className="wb-toggle-row"><input type="checkbox" checked={snapOn} onChange={e => setSnapOn(e.target.checked)} /><span>Snap to grid</span></label>
            <label className="wb-toggle-row"><input type="checkbox" checked={showGrid} onChange={e => setShowGrid(e.target.checked)} /><span>Show grid</span></label>
          </div>

          <div className="wb-tgroup">
            <div className="wb-undo-row">
              <button className="wb-undo-btn" title="Undo (Ctrl+Z)" onClick={undo}>↩ Undo</button>
              <button className="wb-undo-btn" title="Redo (Ctrl+Y)" onClick={redo}>↪ Redo</button>
            </div>
          </div>
        </div>
      </aside>

      {/* ── Canvas ── */}
      <div className="wb-canvas-area">
        <svg
          ref={svgRef}
          className="wb-svg"
          style={{ cursor: svgCursor }}
          onMouseDown={onMouseDown}
          onDoubleClick={onDblClick}
        >
          <defs>
            <pattern id="wbgrid"
              x={pan.x % (GRID * zoom)} y={pan.y % (GRID * zoom)}
              width={GRID * zoom} height={GRID * zoom}
              patternUnits="userSpaceOnUse">
              {showGrid && <circle cx={0} cy={0} r={0.8} fill="var(--text3)" opacity={0.3} />}
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#wbgrid)" />

          <g transform={`translate(${pan.x},${pan.y}) scale(${zoom})`}>
            {/* Containers/swimlanes — bottom layer */}
            {shapes.filter(e => e.type === 'container' || e.type === 'swimlane').map(el => (
              <ElNode key={el.id} el={el} sel={sel.has(el.id)} editing={editing === el.id}
                editText={editText} setEditText={setEditText} commitEdit={commitEdit} zoom={zoom}
                onResizeStart={(dir, ev) => {
                  const { x: mx, y: my } = svgPt(ev.clientX, ev.clientY);
                  dragRef.current = { type: 'resize', elId: el.id, dir, ox: el.x, oy: el.y, ow: el.w, oh: el.h, sx: mx, sy: my };
                }} />
            ))}

            {/* Connectors */}
            {connectors.map(conn => {
              const { d, from, to, arrowPre } = connPath(conn, elemMap);
              const isSel = sel.has(conn.id);
              const connColor = isSel ? '#3b82f6' : (conn.stroke || '#334155');
              const ah = arrowHead(arrowPre, to);
              const mid = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
              return (
                <g key={conn.id} onMouseDown={e => { e.stopPropagation(); setSelected(new Set([conn.id])); }} style={{ cursor: 'pointer' }}>
                  {/* Wide invisible hit area */}
                  <path d={d} fill="none" stroke="transparent" strokeWidth={16} />
                  {/* Selection glow */}
                  {isSel && <path d={d} fill="none" stroke="#93c5fd" strokeWidth={5} strokeLinecap="round" />}
                  {/* Line */}
                  <path d={d} fill="none" stroke={connColor} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
                  {/* Solid filled arrowhead */}
                  {ah && <path d={ah} fill={connColor} stroke={connColor} strokeWidth={1} strokeLinejoin="round" />}
                  {conn.connLabel && (
                    <g>
                      <rect x={mid.x - conn.connLabel.length * 3.5 - 4} y={mid.y - 11} width={conn.connLabel.length * 7 + 8} height={15} rx={3} fill="white" fillOpacity={0.92} />
                      <text x={mid.x} y={mid.y + 1} textAnchor="middle" fontSize={10} fill={conn.stroke || '#334155'} style={{ pointerEvents:'none', userSelect:'none' }}>{conn.connLabel}</text>
                    </g>
                  )}
                </g>
              );
            })}

            {/* Regular shapes */}
            {shapes.filter(e => e.type !== 'container' && e.type !== 'swimlane').map(el => (
              <ElNode key={el.id} el={el} sel={sel.has(el.id)} editing={editing === el.id}
                editText={editText} setEditText={setEditText} commitEdit={commitEdit} zoom={zoom}
                onResizeStart={(dir, ev) => {
                  const { x: mx, y: my } = svgPt(ev.clientX, ev.clientY);
                  dragRef.current = { type: 'resize', elId: el.id, dir, ox: el.x, oy: el.y, ow: el.w, oh: el.h, sx: mx, sy: my };
                }} />
            ))}

            {/* Port handles */}
            {elements.filter(e => e.type !== 'connector').map(el => {
              if (!sel.has(el.id) && hovEl !== el.id && !tool.startsWith('conn')) return null;
              return Object.entries(elPorts(el)).map(([k, p]) => (
                <circle key={`${el.id}-${k}`} cx={p.x} cy={p.y} r={5 / zoom}
                  fill="white" stroke="#3b82f6" strokeWidth={1.5 / zoom}
                  style={{ cursor: 'crosshair', pointerEvents: 'all' }}
                  onMouseDown={e => {
                    e.stopPropagation();
                    const ctype = tool === 'conn-curved' ? 'curved' : tool === 'conn-straight' ? 'straight' : 'elbow';
                    setConnDraw({ fromId: el.id, fromPort: k, startPt: { x: p.x, y: p.y }, endPt: { x: p.x, y: p.y }, connType: ctype });
                  }} />
              ));
            })}

            {/* Connector drawing preview */}
            {connDraw && (() => {
              const { startPt: f, endPt: t, connType } = connDraw;
              let d, pre = f;
              if (connType === 'straight') {
                d = `M ${f.x} ${f.y} L ${t.x} ${t.y}`; pre = f;
              } else if (connType === 'curved') {
                const dx = t.x - f.x;
                d = `M ${f.x} ${f.y} C ${f.x + dx*0.5} ${f.y} ${t.x - dx*0.5} ${t.y} ${t.x} ${t.y}`;
                pre = { x: t.x - dx*0.5, y: t.y };
              } else {
                const mx = (f.x + t.x) / 2;
                d = `M ${f.x} ${f.y} L ${mx} ${f.y} L ${mx} ${t.y} L ${t.x} ${t.y}`;
                pre = { x: mx, y: t.y };
              }
              const ah = arrowHead(pre, t);
              return (
                <g style={{ pointerEvents:'none' }}>
                  <path d={d} fill="none" stroke="#3b82f6" strokeWidth={1.5} strokeDasharray="5,3" />
                  {ah && <path d={ah} fill="#3b82f6" stroke="#3b82f6" strokeWidth={1} strokeLinejoin="round" />}
                </g>
              );
            })()}

            {/* Draw preview rect */}
            {drawing && drawing.w > 4 && drawing.h > 4 && (
              <rect x={drawing.x} y={drawing.y} width={drawing.w} height={drawing.h}
                fill="rgba(59,130,246,0.06)" stroke="#3b82f6" strokeWidth={1/zoom} strokeDasharray={`${5/zoom},${3/zoom}`} />
            )}

            {/* Rubber band */}
            {rubberBand && (
              <rect x={Math.min(rubberBand.x0,rubberBand.x1)} y={Math.min(rubberBand.y0,rubberBand.y1)}
                width={Math.abs(rubberBand.x1-rubberBand.x0)} height={Math.abs(rubberBand.y1-rubberBand.y0)}
                fill="rgba(59,130,246,0.06)" stroke="#3b82f6" strokeWidth={1/zoom} strokeDasharray={`${4/zoom},${2/zoom}`} />
            )}

            {/* Live cursors */}
            {Object.values(cursors).map(cur => (
              <g key={cur.uid} transform={`translate(${cur.x},${cur.y})`} style={{ pointerEvents:'none' }}>
                <path d="M0,0 L0,14 L3.5,10.5 L6,16 L8,15 L5.5,9.5 L10,9.5 Z" fill="#3b82f6" opacity={0.85} transform={`scale(${1/zoom})`} />
                <text x={13/zoom} y={6/zoom} fontSize={10/zoom} fill="#3b82f6" fontWeight={600}>{cur.name}</text>
              </g>
            ))}
          </g>
        </svg>

        {/* Connector label input overlay */}
        {labelEdit && (() => {
          const conn = elements.find(e => e.id === labelEdit.connId);
          if (!conn) return null;
          const { from, to } = connPath(conn, elemMap);
          const sx = ((from.x + to.x) / 2) * zoom + pan.x;
          const sy = ((from.y + to.y) / 2) * zoom + pan.y - 14;
          return (
            <input autoFocus className="wb-conn-label-input" style={{ left: sx - 50, top: sy }}
              defaultValue={conn.connLabel || ''}
              onKeyDown={e => {
                if (e.key === 'Enter' || e.key === 'Escape') {
                  const u = { ...conn, connLabel: e.target.value };
                  setElements(prev => prev.map(el => el.id === conn.id ? u : el));
                  saveEl(u); setLabelEdit(null);
                }
              }}
              onBlur={e => {
                const u = { ...conn, connLabel: e.target.value };
                setElements(prev => prev.map(el => el.id === conn.id ? u : el));
                saveEl(u); setLabelEdit(null);
              }}
            />
          );
        })()}

        {/* Zoom bar */}
        <div className="wb-zoom-bar">
          <button onClick={() => setZoom(z => Math.min(MAX_Z, +(z * 1.25).toFixed(2)))}>+</button>
          <span>{Math.round(zoom * 100)}%</span>
          <button onClick={() => setZoom(z => Math.max(MIN_Z, +(z * 0.8).toFixed(2)))}>−</button>
          <button onClick={fitScreen} title="Fit to screen">⊡</button>
        </div>

        {/* Status bar */}
        <div className="wb-statusbar">
          <span>Tool: <b>{tool}</b></span>
          <span>{shapes.length} shapes · {connectors.length} connectors{sel.size ? ` · ${sel.size} selected` : ''}</span>
          <span className="wb-kbd-hints">V select · R rect · O circle · C connect · Del delete · Ctrl+Z undo</span>
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Element node component
// ─────────────────────────────────────────────────────────────────────────────
function ElNode({ el, sel, editing, editText, setEditText, commitEdit, zoom, onResizeStart }) {
  if (el.type === 'connector') return null;
  const strokeColor = sel ? '#3b82f6' : (el.stroke || '#334155');

  return (
    <g transform={`translate(${el.x},${el.y})`} style={{ cursor: 'move' }}>
      <ShapeBody type={el.type} w={el.w} h={el.h} fill={el.fill || '#ffffff'} stroke={strokeColor} />

      {sel && (
        <rect x={-2} y={-2} width={el.w+4} height={el.h+4}
          fill="none" stroke="#3b82f6" strokeWidth={2/zoom} strokeDasharray={`${5/zoom},${2/zoom}`} rx={2}
          style={{ pointerEvents:'none' }} />
      )}

      {el.label && !editing && (
        <text
          x={el.type === 'swimlane' ? el.w/2 + 19 : el.w/2}
          y={el.type === 'container' ? 14 : el.h/2 + (el.fontSize||13) * 0.38}
          textAnchor="middle"
          fontSize={el.fontSize || 13}
          fill={el.type === 'text' ? (el.stroke || '#334155') : '#1e293b'}
          fontWeight={el.type === 'container' || el.type === 'swimlane' ? 600 : 400}
          style={{ pointerEvents:'none', userSelect:'none' }}
        >{el.label}</text>
      )}

      {editing && (
        <foreignObject x={4} y={el.h/2 - 13} width={el.w - 8} height={28}>
          <input
            style={{ width:'100%', border:'none', outline:'none', background:'transparent', textAlign:'center', fontSize: el.fontSize||13, color:'#1e293b', fontFamily:'inherit' }}
            value={editText} autoFocus
            onChange={e => setEditText(e.target.value)}
            onBlur={commitEdit}
            onKeyDown={e => { if (e.key === 'Enter' || e.key === 'Escape') commitEdit(); e.stopPropagation(); }}
          />
        </foreignObject>
      )}

      {sel && HANDLE_DIRS.map(dir => {
        const [hx, hy] = handlePos(dir, el.w, el.h);
        return (
          <rect key={dir} x={hx - 4/zoom} y={hy - 4/zoom} width={8/zoom} height={8/zoom}
            fill="white" stroke="#3b82f6" strokeWidth={1.5/zoom} rx={1/zoom}
            style={{ cursor: HANDLE_CUR[dir], pointerEvents:'all' }}
            onMouseDown={e => { e.stopPropagation(); onResizeStart && onResizeStart(dir, e); }} />
        );
      })}
    </g>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Icon set
// ─────────────────────────────────────────────────────────────────────────────
function IcCursor()    { return <svg width="13" height="13" viewBox="0 0 14 14" fill="currentColor"><path d="M1 1l4 11 2-4 4 2L1 1z"/></svg>; }
function IcHand()      { return <svg width="13" height="13" viewBox="0 0 20 20" fill="currentColor"><path d="M10 2a1 1 0 011 1v5.5l1-.5a1.5 1.5 0 012 1.4V12a5 5 0 01-5 5H8a5 5 0 01-5-5v-3a1 1 0 012 0v1h1V3a1 1 0 012 0v4h1V3a1 1 0 011-1z"/></svg>; }
function IcRect()      { return <svg width="13" height="13" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5"><rect x="1" y="2" width="12" height="10"/></svg>; }
function IcRounded()   { return <svg width="13" height="13" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5"><rect x="1" y="2" width="12" height="10" rx="3"/></svg>; }
function IcCircle()    { return <svg width="13" height="13" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5"><circle cx="7" cy="7" r="5.5"/></svg>; }
function IcDiamond()   { return <svg width="13" height="13" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5"><polygon points="7,1 13,7 7,13 1,7"/></svg>; }
function IcDecision()  { return <svg width="13" height="13" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5"><polygon points="7,1 13,7 7,13 1,7"/></svg>; }
function IcParallel()  { return <svg width="13" height="13" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5"><polygon points="3,2 13,2 11,12 1,12"/></svg>; }
function IcCylinder()  { return <svg width="13" height="13" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5"><ellipse cx="7" cy="3" rx="5" ry="2"/><line x1="2" y1="3" x2="2" y2="11"/><line x1="12" y1="3" x2="12" y2="11"/><ellipse cx="7" cy="11" rx="5" ry="2"/></svg>; }
function IcCloud()     { return <svg width="13" height="13" viewBox="0 0 20 16" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M4 13a4 4 0 01-.5-7.95A5 5 0 0113.9 7H14a3 3 0 010 6H4z"/></svg>; }
function IcHex()       { return <svg width="13" height="13" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5"><polygon points="7,1 12,3.5 12,8.5 7,13 2,8.5 2,3.5"/></svg>; }
function IcText()      { return <svg width="13" height="13" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5"><line x1="2" y1="3" x2="12" y2="3"/><line x1="7" y1="3" x2="7" y2="12"/></svg>; }
function IcContainer() { return <svg width="13" height="13" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray="3 1.5"><rect x="1" y="1" width="12" height="12" rx="2"/></svg>; }
function IcSwimlane()  { return <svg width="13" height="13" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5"><rect x="1" y="1" width="12" height="12"/><line x1="4" y1="1" x2="4" y2="13"/></svg>; }
function IcElbow()     { return <svg width="13" height="13" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5"><polyline points="2,12 2,5 12,5 12,2"/><polyline points="10,1 12,3 10,5"/></svg>; }
function IcStraight()  { return <svg width="13" height="13" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5"><line x1="2" y1="12" x2="12" y2="2"/><polyline points="10,1 12,2 11,4"/></svg>; }
function IcCurved()    { return <svg width="13" height="13" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M2 12 C 2 5, 12 9, 12 2"/><polyline points="10,1 12,2 11,4"/></svg>; }
function IcLbl({ label }) { return <span style={{ fontSize:9, fontWeight:700, letterSpacing:'-0.3px' }}>{label}</span>; }
