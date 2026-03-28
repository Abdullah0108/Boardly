'use client';

import { supabase } from '@/lib/supabase';
import { teamColor } from '@/lib/constants';
import Avatar from '@/components/Avatar';
import OrgSwitcher from '@/components/OrgSwitcher';
import { Settings, LogOut, ListTodo, BookOpen, IconHash, IconFiles, IconBook, IconTimer, IconDashboard, IconCalendar, IconFocus, IconHabit, IconWhiteboard, IconDailyLog, IconTeamActivity } from '@/components/icons';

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
  hasAccess,
}) {
  const totalUnread = Object.values(chatUnread || {}).reduce((s, n) => s + n, 0);
  const avatarColor = member?.settings?.avatarColor ?? '#3b82f6';

  // Shorthand: returns true if no hasAccess prop provided (backward-compat)
  const can = (featureId) => !hasAccess || hasAccess(featureId);

  return (
    <aside
      className={`sidebar${isOpen ? ' open' : ''}${isCollapsed && !isOpen ? ' desk-collapsed' : ''}${isFloating ? ' sidebar-floating' : ''}`}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
    >
      <OrgSwitcher
        memberships={memberships}
        activeWsId={activeWsId}
        onSwitch={switchWorkspace}
        onAddWorkspace={() => setShowAddWs(true)}
        onManage={() => setShowManage(true)}
      />

      <nav className="sidebar-nav">

        {/* Dashboard — core feature, always visible */}
        {can('dashboard') && (
          <button
            className={`nav-btn${view === 'dashboard' ? ' active' : ''}`}
            onClick={() => { setView('dashboard'); onClose(); }}
            title="Dashboard"
          >
            <IconDashboard size={18} />
            <span className="nav-label">Dashboard</span>
          </button>
        )}

        {/* Teams (tickets) — core feature, always visible */}
        {myTeams.map((t, i) => {
          const wsTeams = memberships.find((ms) => ms.workspace?.id === activeWsId)?.teams ?? [];
          const colorIdx = wsTeams.findIndex((wt) => wt.id === t.id);
          return (
            <button
              key={t.id}
              className={`team-nav-btn${activeTeam?.id === t.id ? ' active' : ''}`}
              onClick={() => setActiveTeam(t)}
              title={t.name}
            >
              <div className="team-dot" style={{ background: teamColor(colorIdx >= 0 ? colorIdx : i) }}>
                {t.name[0]?.toUpperCase()}
              </div>
              <span className="team-dot-label">Tickets</span>
            </button>
          );
        })}

        {/* Tasks — core */}
        {can('tasks') && (
          <button
            className={`nav-btn${view === 'todos' ? ' active' : ''}`}
            onClick={() => { setView('todos'); onClose(); }}
            title="My Tasks"
          >
            <ListTodo size={18} />
            <span className="nav-label">Tasks</span>
          </button>
        )}

        {/* Journal — core */}
        {can('journal') && (
          <button
            className={`nav-btn${view === 'journal' ? ' active' : ''}`}
            onClick={() => { setView('journal'); onClose(); }}
            title="Journal"
          >
            <BookOpen size={18} />
            <span className="nav-label">Journal</span>
          </button>
        )}

        {/* Chat — paid */}
        {can('chat') && (
          <button
            className={`nav-btn${view === 'chat' ? ' active' : ''}`}
            onClick={() => { setView('chat'); onClose(); }}
            title="Chat"
            style={{ position: 'relative' }}
          >
            <IconHash size={18} />
            <span className="nav-label">Chat</span>
            {totalUnread > 0 && (
              <span className="sidebar-badge" style={{ position: 'absolute', top: 4, right: 4, minWidth: 16, height: 16, fontSize: 9 }}>
                {totalUnread > 99 ? '99+' : totalUnread}
              </span>
            )}
          </button>
        )}

        {/* Files — paid */}
        {can('files') && (
          <button
            className={`nav-btn${view === 'files' ? ' active' : ''}`}
            onClick={() => { setView('files'); onClose(); }}
            title="Files"
          >
            <IconFiles size={18} />
            <span className="nav-label">Files</span>
          </button>
        )}

        {/* Wiki — paid */}
        {can('wiki') && (
          <button
            className={`nav-btn${view === 'wiki' ? ' active' : ''}`}
            onClick={() => { setView('wiki'); onClose(); }}
            title="Wiki"
          >
            <IconBook size={18} />
            <span className="nav-label">Wiki</span>
          </button>
        )}

        {/* Time — paid */}
        {can('time') && (
          <button
            className={`nav-btn${view === 'time' ? ' active' : ''}`}
            onClick={() => { setView('time'); onClose(); }}
            title="Time"
            style={{ position: 'relative' }}
          >
            <IconTimer size={18} />
            <span className="nav-label">Time</span>
            {activeTimer?.is_running && (
              <span style={{ position: 'absolute', top: 4, right: 4, width: 6, height: 6, borderRadius: '50%', background: 'var(--green)', animation: 'tt-dot-pulse 1.4s ease-in-out infinite' }} />
            )}
          </button>
        )}

        {/* Calendar — paid */}
        {can('calendar') && (
          <button
            className={`nav-btn${view === 'calendar' ? ' active' : ''}`}
            onClick={() => { setView('calendar'); onClose(); }}
            title="Calendar"
          >
            <IconCalendar size={18} />
            <span className="nav-label">Calendar</span>
          </button>
        )}

        {/* Focus — paid */}
        {can('focus') && (
          <button
            className={`nav-btn${view === 'focus' ? ' active' : ''}`}
            onClick={() => { setView('focus'); onClose(); }}
            title="Focus"
            style={{ position: 'relative' }}
          >
            <IconFocus size={18} />
            <span className="nav-label">Focus</span>
            {focusSession && (
              <span style={{ position: 'absolute', top: 4, right: 4, width: 6, height: 6, borderRadius: '50%', background: 'var(--green)', animation: 'tt-dot-pulse 1.4s ease-in-out infinite' }} />
            )}
          </button>
        )}

        {/* Habits — paid */}
        {can('habits') && (
          <button
            className={`nav-btn${view === 'habits' ? ' active' : ''}`}
            onClick={() => { setView('habits'); onClose(); }}
            title="Habits"
          >
            <IconHabit size={18} />
            <span className="nav-label">Habits</span>
          </button>
        )}

        {/* Whiteboard — paid */}
        {can('whiteboard') && (
          <button
            className={`nav-btn${view === 'whiteboard' ? ' active' : ''}`}
            onClick={() => { setView('whiteboard'); onClose(); }}
            title="Whiteboard"
          >
            <IconWhiteboard size={18} />
            <span className="nav-label">Whiteboard</span>
          </button>
        )}

        {/* Daily Logs — paid */}
        {can('daily_logs') && (
          <button
            className={`nav-btn${view === 'daily-logs' ? ' active' : ''}`}
            onClick={() => { setView('daily-logs'); onClose(); }}
            title="Daily Logs"
          >
            <IconDailyLog size={18} />
            <span className="nav-label">Daily Logs</span>
          </button>
        )}

        {/* Team Activity — paid + manager/founder only */}
        {can('team_activity') && (member?.is_founder || member?.permission_level === 'manager') && (
          <button
            className={`nav-btn${view === 'team-daily' ? ' active' : ''}`}
            onClick={() => { setView('team-daily'); onClose(); }}
            title="Team Activity"
          >
            <IconTeamActivity size={18} />
            <span className="nav-label">Team Activity</span>
          </button>
        )}

      </nav>

      {/* Bottom: avatar + sign out */}
      <div className="sidebar-bottom">
        <button
          title="Profile & customize"
          style={{ background: 'none', border: 'none', cursor: 'pointer', borderRadius: 8, padding: 2 }}
          onClick={() => setShowCustomize(true)}
        >
          <Avatar name={member?.full_name || user?.email} color={avatarColor} src={member?.settings?.avatar ?? null} size={32} />
        </button>
        <button
          className="ibtn"
          title="Sign out"
          style={{ padding: '6px', borderRadius: 8, width: '100%' }}
          onClick={() => supabase.auth.signOut()}
        >
          <LogOut size={16} />
        </button>
      </div>
    </aside>
  );
}
