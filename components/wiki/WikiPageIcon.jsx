/* ─── B&W page icon system ──────────────────────────────────────
   Stores icon keys as strings in the DB (e.g. 'doc', 'sop').
   Renders clean monochrome SVGs everywhere in the wiki.
   Falls back gracefully for any legacy emoji stored in DB.
─────────────────────────────────────────────────────────────── */

const SVGs = {
  doc: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
      <polyline points="14 2 14 8 20 8"/>
      <line x1="8" y1="13" x2="16" y2="13"/>
      <line x1="8" y1="17" x2="13" y2="17"/>
    </svg>
  ),
  sop: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="9" y="2" width="6" height="3" rx="1"/>
      <path d="M9 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2h-3"/>
      <line x1="8" y1="10" x2="16" y2="10"/>
      <line x1="8" y1="14" x2="14" y2="14"/>
      <line x1="8" y1="18" x2="11" y2="18"/>
    </svg>
  ),
  onboarding: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="9" cy="7" r="3"/>
      <path d="M3 21v-2a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v2"/>
      <line x1="17" y1="10" x2="22" y2="10"/>
      <line x1="19.5" y1="7.5" x2="19.5" y2="12.5"/>
    </svg>
  ),
  meeting: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="4" width="18" height="17" rx="2"/>
      <line x1="8" y1="2" x2="8" y2="6"/>
      <line x1="16" y1="2" x2="16" y2="6"/>
      <line x1="3" y1="9" x2="21" y2="9"/>
      <line x1="7" y1="13" x2="11" y2="13"/>
      <line x1="7" y1="17" x2="13" y2="17"/>
    </svg>
  ),
  spec: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="9"/>
      <line x1="12" y1="3" x2="12" y2="21"/>
      <line x1="3" y1="12" x2="21" y2="12"/>
      <path d="M11.5 3a17 17 0 0 0 0 18"/>
      <path d="M12.5 3a17 17 0 0 1 0 18"/>
    </svg>
  ),
  retro: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 12a9 9 0 0 1 9-9 9 9 0 0 1 6.3 2.6L21 8"/>
      <path d="M21 3v5h-5"/>
      <path d="M21 12a9 9 0 0 1-9 9 9 9 0 0 1-6.3-2.6L3 16"/>
      <path d="M3 21v-5h5"/>
    </svg>
  ),
  decision: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <line x1="12" y1="3" x2="12" y2="8"/>
      <path d="M5 8h14"/>
      <path d="M5 8 3 16h6.5"/>
      <path d="M19 8l2 8h-6.5"/>
      <path d="M9.5 16a3.5 3.5 0 0 0 5 0"/>
    </svg>
  ),
  handbook: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/>
      <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>
      <line x1="9" y1="7" x2="15" y2="7"/>
      <line x1="9" y1="11" x2="15" y2="11"/>
    </svg>
  ),
  note: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
      <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
    </svg>
  ),
  task: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="9 11 12 14 22 4"/>
      <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>
    </svg>
  ),
  idea: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <line x1="12" y1="2" x2="12" y2="3"/>
      <path d="M12 6a6 6 0 0 1 6 6c0 2.5-1.5 4.5-3 5.5V19a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1v-1.5C7.5 16.5 6 14.5 6 12a6 6 0 0 1 6-6z"/>
      <line x1="10" y1="21" x2="14" y2="21"/>
    </svg>
  ),
  code: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="16 18 22 12 16 6"/>
      <polyline points="8 6 2 12 8 18"/>
    </svg>
  ),
};

/* All available icon options for the picker */
export const WIKI_ICON_OPTIONS = [
  { key: 'doc',        label: 'Document' },
  { key: 'note',       label: 'Note' },
  { key: 'sop',        label: 'Procedure' },
  { key: 'meeting',    label: 'Meeting' },
  { key: 'onboarding', label: 'Onboarding' },
  { key: 'spec',       label: 'Spec' },
  { key: 'retro',      label: 'Retro' },
  { key: 'decision',   label: 'Decision' },
  { key: 'handbook',   label: 'Handbook' },
  { key: 'task',       label: 'Tasks' },
  { key: 'idea',       label: 'Idea' },
  { key: 'code',       label: 'Code' },
];

/* Renders the correct icon for any stored icon value */
export default function WikiPageIcon({ icon, size = 18, className = '' }) {
  const svg = SVGs[icon];
  if (svg) {
    return (
      <span
        className={`wiki-page-icon-svg ${className}`}
        style={{ width: size, height: size, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, color: 'var(--text2)' }}
      >
        <svg
          viewBox="0 0 24 24"
          width={size}
          height={size}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          {/* Clone the paths from SVGs map */}
          {svg.props.children}
        </svg>
      </span>
    );
  }
  /* Legacy emoji fallback — render greyscale */
  return (
    <span
      className={`wiki-page-icon-emoji ${className}`}
      style={{ fontSize: size * 0.85, lineHeight: 1, filter: 'grayscale(1)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}
    >
      {icon || '📄'}
    </span>
  );
}
