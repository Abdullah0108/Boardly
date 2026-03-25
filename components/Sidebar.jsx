'use client';

import { supabase } from '@/lib/supabase';
import { teamColor } from '@/lib/constants';
import Avatar from '@/components/Avatar';
import OrgSwitcher from '@/components/OrgSwitcher';
import { Settings, LogOut, Palette, Moon, Sun, OrbitLogo, X, ListTodo, BookOpen, IconHash, IconFiles, IconBook, IconTimer, IconDashboard, IconCalendar, IconFocus } from '@/components/icons';

export default function Sidebar({
  memberships,
  activeWsId,
  switchWorkspace,
  myTeams,
  teamMemberLinks,
  member,
  user,
  activeTeam,
  setActiveTeam,
  setShowManage,
  setShowCustomize,
  setShowAddWs,
  isOpen,
  isCollapsed,
  isFloating,
  onMouseEnter,
  onMouseLeave,
  onClose,
  view,
  setView,
  chatUnread,
  activeTimer,
  focusSession,
}) {
  const isDark = member?.settings?.theme === 'dark';
  const totalUnread = Object.values(chatUnread || {}).reduce((s, n) => s + n, 0);

  const avatarColor = member?.settings?.avatarColor ?? '#3b82f6';

  return (
    <aside
      className={`sidebar${isOpen ? ' open' : ''}${isCollapsed && !isOpen ? ' desk-collapsed' : ''}${isFloating ? ' sidebar-floating' : ''}`}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
    >
      {/* Logo */}
      <div className="sidebar-logo">
        <div className="logo-mark">
          <OrbitLogo size={14} />
        </div>
        <div>
          <div className="logo-text">Bordly</div>
          <div className="logo-sub">board</div>
        </div>
      </div>

      {/* Org switcher — always visible, shows all orgs */}
      <OrgSwitcher
        memberships={memberships}
        activeWsId={activeWsId}
        onSwitch={switchWorkspace}
        onAddWorkspace={() => setShowAddWs(true)}
        onManage={() => setShowManage(true)}
      />

      {/* Teams nav */}
      <nav className="sidebar-nav">
        <button
          className={`nav-btn${view === 'dashboard' ? ' active' : ''}`}
          onClick={() => { setView('dashboard'); onClose(); }}
        >
          <IconDashboard size={14} /> Dashboard
        </button>

        <div className="nav-sec" style={{ marginTop: 10 }}>Teams</div>
        {myTeams.length === 0 && (
          <div style={{ fontSize: 11, color: 'var(--text3)', padding: '4px 10px 8px', lineHeight: 1.5 }}>
            Not assigned to any team yet.
          </div>
        )}
        {myTeams.map((t, i) => {
          // Find the color index relative to ALL teams in workspace (for consistent color)
          const wsTeams = memberships.find((ms) => ms.workspace?.id === activeWsId)?.teams ?? [];
          const colorIdx = wsTeams.findIndex((wt) => wt.id === t.id);
          const memberCount = teamMemberLinks.filter((tm) => tm.team_id === t.id).length;
          return (
            <button
              key={t.id}
              className={`team-nav-btn${activeTeam?.id === t.id ? ' active' : ''}`}
              onClick={() => setActiveTeam(t)}
            >
              <div className="team-dot" style={{ background: teamColor(colorIdx >= 0 ? colorIdx : i) }} />
              {t.name}
              <span style={{ marginLeft: 'auto', fontSize: 10, fontFamily: 'var(--mono)', opacity: .6 }}>
                {memberCount}
              </span>
            </button>
          );
        })}

        {/* Personal tools */}
        <div className="nav-sec" style={{ marginTop: 10 }}>Personal</div>
        <button
          className={`nav-btn${view === 'todos' ? ' active' : ''}`}
          onClick={() => { setView('todos'); onClose(); }}
        >
          <ListTodo /> My Tasks
        </button>
        <button
          className={`nav-btn${view === 'journal' ? ' active' : ''}`}
          onClick={() => { setView('journal'); onClose(); }}
        >
          <BookOpen /> Journal
        </button>

        {/* Workspace tools */}
        <div className="nav-sec" style={{ marginTop: 10 }}>Workspace</div>
        <button
          className={`nav-btn${view === 'chat' ? ' active' : ''}`}
          onClick={() => { setView('chat'); onClose(); }}
          style={{ position: 'relative' }}
        >
          <IconHash size={14} /> Chat
          {totalUnread > 0 && (
            <span className="sidebar-badge">{totalUnread > 99 ? '99+' : totalUnread}</span>
          )}
        </button>
        <button
          className={`nav-btn${view === 'files' ? ' active' : ''}`}
          onClick={() => { setView('files'); onClose(); }}
        >
          <IconFiles size={14} /> Files
        </button>
        <button
          className={`nav-btn${view === 'wiki' ? ' active' : ''}`}
          onClick={() => { setView('wiki'); onClose(); }}
        >
          <IconBook size={14} /> Wiki
        </button>
        <button
          className={`nav-btn${view === 'time' ? ' active' : ''}`}
          onClick={() => { setView('time'); onClose(); }}
          style={{ position: 'relative' }}
        >
          <IconTimer size={14} /> Time
          {activeTimer?.is_running && (
            <span style={{
              marginLeft: 'auto',
              width: 7, height: 7, borderRadius: '50%',
              background: 'var(--green)',
              animation: 'tt-dot-pulse 1.4s ease-in-out infinite',
              flexShrink: 0,
            }} />
          )}
        </button>
        <button
          className={`nav-btn${view === 'calendar' ? ' active' : ''}`}
          onClick={() => { setView('calendar'); onClose(); }}
        >
          <IconCalendar size={14} /> Calendar
        </button>
        <button
          className={`nav-btn${view === 'focus' ? ' active' : ''}`}
          onClick={() => { setView('focus'); onClose(); }}
          style={{ position: 'relative' }}
        >
          <IconFocus size={14} /> Focus
          {focusSession && (
            <span style={{
              marginLeft: 'auto',
              width: 7, height: 7, borderRadius: '50%',
              background: 'var(--green)',
              animation: 'tt-dot-pulse 1.4s ease-in-out infinite',
              flexShrink: 0,
            }} />
          )}
        </button>
      </nav>

      {/* Bottom: user info + actions */}
      <div className="sidebar-bottom">
        <div className="user-row">
          <Avatar name={member?.full_name || user?.email} color={avatarColor} src={member?.settings?.avatar ?? null} size={30} />
          <div className="user-info">
            <div className="user-name">{member?.full_name || user?.email}</div>
            <div className="user-role">{member?.role}</div>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 4, marginTop: 8 }}>
          <button
            className="ibtn"
            title="Customize"
            style={{ flex: 1, borderRadius: 7, background: 'var(--surface2)', border: '1px solid var(--border)' }}
            onClick={() => setShowCustomize(true)}
          >
            <Palette />
            <span style={{ fontSize: 11, marginLeft: 4, fontWeight: 500 }}>Customize</span>
          </button>
          <button
            className="ibtn"
            title={isDark ? 'Switch to Light' : 'Switch to Dark'}
            style={{ padding: '5px 8px', borderRadius: 7, background: 'var(--surface2)', border: '1px solid var(--border)' }}
            onClick={() => setShowCustomize(true)}
          >
            {isDark ? <Sun /> : <Moon />}
          </button>
          <button
            className="ibtn"
            title="Sign out"
            style={{ padding: '5px 8px', borderRadius: 7 }}
            onClick={() => supabase.auth.signOut()}
          >
            <LogOut />
          </button>
        </div>
      </div>
    </aside>
  );
}
