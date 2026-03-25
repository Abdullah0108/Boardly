'use client';

import { useState, useRef, useEffect } from 'react';
import { ChevronDown, Plus, Settings, IconWorkspace } from '@/components/icons';

export default function OrgSwitcher({ memberships, activeWsId, onSwitch, onAddWorkspace, onManage }) {
  const [open, setOpen]       = useState(false);
  const [pos,  setPos]        = useState({ top: 0, left: 0 });
  const btnRef                = useRef(null);
  const dropRef               = useRef(null);

  const active = memberships.find((m) => m.workspace?.id === activeWsId);

  const handleToggle = () => {
    if (!open && btnRef.current) {
      const r = btnRef.current.getBoundingClientRect();
      setPos({ top: r.bottom + 4, left: r.left });
    }
    setOpen((o) => !o);
  };

  // Close on outside click
  useEffect(() => {
    const handler = (e) => {
      if (
        dropRef.current && !dropRef.current.contains(e.target) &&
        btnRef.current  && !btnRef.current.contains(e.target)
      ) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  // Reposition on scroll / resize
  useEffect(() => {
    if (!open) return;
    const reposition = () => {
      if (btnRef.current) {
        const r = btnRef.current.getBoundingClientRect();
        setPos({ top: r.bottom + 4, left: r.left });
      }
    };
    window.addEventListener('scroll', reposition, true);
    window.addEventListener('resize', reposition);
    return () => {
      window.removeEventListener('scroll', reposition, true);
      window.removeEventListener('resize', reposition);
    };
  }, [open]);

  return (
    <div className="org-switcher">
      <button className="org-switcher-btn" ref={btnRef} onClick={handleToggle}>
        <span className="org-icon"><IconWorkspace size={14} /></span>
        <span className="org-name">{active?.workspace?.name ?? 'Select workspace'}</span>
        <ChevronDown />
      </button>

      {open && (
        <div
          className="org-dropdown"
          ref={dropRef}
          style={{ position: 'fixed', top: pos.top, left: pos.left }}
        >
          {memberships.map((ms) => (
            <button
              key={ms.workspace.id}
              className={`org-item${ms.workspace.id === activeWsId ? ' active' : ''}`}
              onClick={() => { onSwitch(ms.workspace.id); setOpen(false); }}
            >
              <span className="org-icon"><IconWorkspace size={14} /></span>
              <span className="org-label">{ms.workspace.name}</span>
              <span style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 4 }}>
                {ms.member.is_founder && (
                  <span style={{
                    fontSize: 9, fontFamily: 'var(--mono)', background: '#fef3c7',
                    color: '#92400e', padding: '1px 5px', borderRadius: 3, fontWeight: 700,
                    letterSpacing: '.05em', textTransform: 'uppercase',
                  }}>
                    Founder
                  </span>
                )}
                {ms.member.is_founder && onManage && (
                  <span
                    className="org-manage-btn"
                    title="Manage this workspace"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSwitch(ms.workspace.id);
                      setOpen(false);
                      onManage();
                    }}
                  >
                    <Settings size={11} />
                  </span>
                )}
              </span>
            </button>
          ))}

          <div className="org-divider" />
          <button className="org-add-btn" onClick={() => { setOpen(false); onAddWorkspace(); }}>
            <Plus /> Add / Join workspace
          </button>
        </div>
      )}
    </div>
  );
}
