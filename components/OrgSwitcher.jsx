'use client';

import { useState, useRef, useEffect } from 'react';
import { ChevronDown, Plus, Settings, IconWorkspace } from '@/components/icons';

export default function OrgSwitcher({ memberships, activeWsId, onSwitch, onAddWorkspace, onManage }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  const active = memberships.find((m) => m.workspace?.id === activeWsId);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handler = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  return (
    <div className="org-switcher" ref={ref}>
      <button className="org-switcher-btn" onClick={() => setOpen((o) => !o)}>
        {active?.workspace?.settings?.logo
          ? <img src={active.workspace.settings.logo} alt="" className="org-logo-img" />
          : <span className="org-icon"><IconWorkspace size={14} /></span>
        }
        <span className="org-name">{active?.workspace?.name ?? 'Select workspace'}</span>
        <ChevronDown />
      </button>

      {open && (
        <div className="org-dropdown">
          {memberships.map((ms) => (
            <button
              key={ms.workspace.id}
              className={`org-item${ms.workspace.id === activeWsId ? ' active' : ''}`}
              onClick={() => { onSwitch(ms.workspace.id); setOpen(false); }}
            >
              {ms.workspace?.settings?.logo
                ? <img src={ms.workspace.settings.logo} alt="" className="org-logo-img" />
                : <span className="org-icon">{ms.workspace?.settings?.icon || '🏢'}</span>
              }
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
