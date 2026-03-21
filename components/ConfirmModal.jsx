'use client';

/**
 * Shared in-app confirm/alert dialog — replaces browser confirm() and alert().
 *
 * Usage:
 *   const [confirmState, setConfirmState] = useState(null);
 *
 *   // Trigger:
 *   setConfirmState({
 *     title: 'Delete event?',
 *     message: 'This cannot be undone.',
 *     confirmLabel: 'Delete',        // default: 'Confirm'
 *     danger: true,                  // red button (default true)
 *     onConfirm: () => doTheThing(),
 *   });
 *
 *   // In JSX:
 *   {confirmState && (
 *     <ConfirmModal {...confirmState} onCancel={() => setConfirmState(null)} />
 *   )}
 */
export default function ConfirmModal({
  title,
  message,
  confirmLabel = 'Confirm',
  danger = true,
  onConfirm,
  onCancel,
}) {
  const handleConfirm = () => { onConfirm?.(); onCancel?.(); };

  return (
    <div
      className="cm-overlay"
      onClick={(e) => e.target === e.currentTarget && onCancel?.()}
    >
      <div className="cm-box">
        <div className={`cm-icon ${danger ? 'cm-icon-danger' : 'cm-icon-info'}`}>
          {danger ? (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="3 6 5 6 21 6"/>
              <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>
              <path d="M10 11v6"/><path d="M14 11v6"/>
              <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>
            </svg>
          ) : (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10"/>
              <line x1="12" y1="8" x2="12" y2="12"/>
              <line x1="12" y1="16" x2="12.01" y2="16"/>
            </svg>
          )}
        </div>
        <h3 className="cm-title">{title}</h3>
        {message && <p className="cm-message">{message}</p>}
        <div className="cm-actions">
          <button className="cm-cancel" onClick={onCancel}>Cancel</button>
          <button
            className={danger ? 'cm-confirm-danger' : 'cm-confirm-info'}
            onClick={handleConfirm}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
