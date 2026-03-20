'use client';

import { useState, useRef, useEffect } from 'react';
import { ChevronDown } from '@/components/icons';

/**
 * CustomSelect — fully styled dropdown replacing native <select>
 *
 * Props:
 *   value        — currently selected value
 *   onChange(v)  — called with new value string
 *   options      — [{ value, label, color? }]
 *   style        — optional override for the trigger button
 */
export default function CustomSelect({ value, onChange, options, style, hasError }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  const selected = options.find((o) => o.value === value) ?? options[0];

  useEffect(() => {
    const handler = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  return (
    <div className="csel-wrap" ref={ref}>
      <button
        type="button"
        className={`csel-trigger${hasError ? ' csel-error' : ''}`}
        onClick={() => setOpen((o) => !o)}
        style={style}
      >
        {selected?.color && (
          <span className="csel-dot" style={{ background: selected.color }} />
        )}
        <span className="csel-value">{selected?.label ?? value}</span>
        <ChevronDown style={{ width: 13, height: 13, opacity: .6, flexShrink: 0, transition: 'transform .15s', transform: open ? 'rotate(180deg)' : 'none' }} />
      </button>

      {open && (
        <div className="csel-dropdown">
          {options.map((opt) => (
            <button
              key={opt.value}
              type="button"
              className={`csel-option${opt.value === value ? ' active' : ''}`}
              onClick={() => { onChange(opt.value); setOpen(false); }}
              style={opt.value === value && opt.color ? { color: opt.color } : undefined}
            >
              {opt.color && (
                <span className="csel-dot" style={{ background: opt.color }} />
              )}
              {opt.label}
              {opt.value === value && <span className="csel-check">✓</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
