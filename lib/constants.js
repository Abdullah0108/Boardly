export const COLS = [
  { id: 'todo',       label: 'To Do',        color: '#94a3b8' },
  { id: 'inprogress', label: 'In Progress',  color: '#3b82f6' },
  { id: 'review',     label: 'Under Review', color: '#8b5cf6' },
  { id: 'done',       label: 'Completed',    color: '#16a34a' },
];

export const TEAM_COLORS = [
  '#3b82f6', '#8b5cf6', '#16a34a', '#b45309',
  '#dc2626', '#0891b2', '#7c3aed', '#be185d',
];

export const ACCENT_PRESETS = [
  '#2f54eb', '#7c3aed', '#db2777', '#dc2626',
  '#16a34a', '#0891b2', '#b45309', '#1a1916',
];

export const AVATAR_COLOR_PRESETS = [
  '#3b82f6', '#8b5cf6', '#16a34a', '#b45309',
  '#dc2626', '#0891b2', '#be185d', '#7c3aed',
];

export const teamColor = (i) => TEAM_COLORS[i % TEAM_COLORS.length];

/** Use crypto.randomUUID() for UUID-compatible IDs (matches Supabase uuid PKs) */
export const uid = () =>
  typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

export const isOD = (d, s) => !!(d && s !== 'done' && new Date(d) < new Date());

export const fmtD = (d) =>
  d ? new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '';

export const initials = (name) =>
  name ? name.split(' ').map((w) => w[0]).join('').toUpperCase().slice(0, 2) : '?';

export const parseMentions = (txt) => {
  const parts = [];
  let last = 0;
  const re = /@([\w ]+?)(?=\s|@|$)/g;
  let m;
  while ((m = re.exec(txt)) !== null) {
    if (m.index > last) parts.push({ t: 'text', v: txt.slice(last, m.index) });
    parts.push({ t: 'mention', v: m[0] });
    last = m.index + m[0].length;
  }
  if (last < txt.length) parts.push({ t: 'text', v: txt.slice(last) });
  return parts;
};

/** Normalize a raw Supabase ticket row to the app's shape */
export const normalizeTicket = (t) => ({
  ...t,
  dueDate: t.due_date || '',
  comments: t.comments || [],
});
