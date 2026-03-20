'use client';

import { useEffect, useCallback } from 'react';

// Detect if a URL / type is an image
function isImageFile(att) {
  if (att.type?.startsWith('image/')) return true;
  return /\.(png|jpe?g|gif|webp|svg)(\?.*)?$/i.test(att.url ?? '');
}

export default function Lightbox({ items = [], index, onClose, onNavigate }) {
  const item = items[index];
  const hasPrev = index > 0;
  const hasNext = index < items.length - 1;

  const handleKey = useCallback((e) => {
    if (e.key === 'Escape')      onClose();
    if (e.key === 'ArrowLeft'  && hasPrev) onNavigate(index - 1);
    if (e.key === 'ArrowRight' && hasNext) onNavigate(index + 1);
  }, [index, hasPrev, hasNext, onClose, onNavigate]);

  useEffect(() => {
    document.addEventListener('keydown', handleKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', handleKey);
      document.body.style.overflow = '';
    };
  }, [handleKey]);

  if (!item) return null;
  const isImage = isImageFile(item);

  return (
    <div className="lb-overlay" onClick={onClose}>
      <div className="lb-box" onClick={(e) => e.stopPropagation()}>

        {/* Close */}
        <button className="lb-close" onClick={onClose} aria-label="Close">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>

        {/* Previous */}
        {hasPrev && (
          <button className="lb-nav lb-prev" onClick={() => onNavigate(index - 1)} aria-label="Previous">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <polyline points="15 18 9 12 15 6" />
            </svg>
          </button>
        )}

        {/* Content */}
        <div className="lb-content">
          {isImage ? (
            <img src={item.url} alt={item.name || 'attachment'} className="lb-img" />
          ) : (
            <div className="lb-pdf-wrap">
              <iframe
                src={item.url}
                title={item.name || 'document'}
                className="lb-iframe"
              />
            </div>
          )}
        </div>

        {/* Next */}
        {hasNext && (
          <button className="lb-nav lb-next" onClick={() => onNavigate(index + 1)} aria-label="Next">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <polyline points="9 18 15 12 9 6" />
            </svg>
          </button>
        )}

        {/* Caption + open link */}
        <div className="lb-footer">
          {item.name && <span className="lb-caption">{item.name}</span>}
          {items.length > 1 && (
            <span className="lb-counter">{index + 1} / {items.length}</span>
          )}
          <a
            href={item.url}
            target="_blank"
            rel="noopener noreferrer"
            className="lb-open"
            onClick={(e) => e.stopPropagation()}
          >
            Open in new tab ↗
          </a>
        </div>

      </div>
    </div>
  );
}
