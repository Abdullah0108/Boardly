'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { COLS, uid, isOD, normalizeTicket } from '@/lib/constants';

import AuthScreen      from '@/components/AuthScreen';
import WorkspaceSetup  from '@/components/WorkspaceSetup';
import Sidebar         from '@/components/Sidebar';
import Column          from '@/components/Column';
import TicketModal     from '@/components/TicketModal';
import ManageModal     from '@/components/ManageModal';
import CustomizeModal     from '@/components/CustomizeModal';
import NotificationPanel from '@/components/NotificationPanel';
import TodoView          from '@/components/TodoView';
import JournalView       from '@/components/JournalView';
import ChatView          from '@/components/chat/ChatView';
import FilesView         from '@/components/files/FilesView';
import WikiView          from '@/components/wiki/WikiView';
import TimeTrackerView  from '@/components/TimeTracker/TimeTrackerView';
import CalendarView     from '@/components/Calendar/CalendarView';
import DashboardView    from '@/components/Dashboard/DashboardView';
import HabitsView        from '@/components/HabitsView';
import WhiteboardView    from '@/components/whiteboard/WhiteboardView';
import FocusMode         from '@/components/FocusMode';
import Toast             from '@/components/Toast';
import DailyWrapUp       from '@/components/DailyWrapUp';
import DailyLogsView     from '@/components/DailyLogsView';
import TeamDailyView     from '@/components/TeamDailyView';
import YesterdayCard     from '@/components/YesterdayCard';
import { Plus, SearchI, Bell, Menu, Settings, IconWrapUp } from '@/components/icons';
import { fmtElapsed } from '@/components/TimeTracker/TimerButton';
import { hasAccess, viewToFeatureId } from '@/lib/features';
import UpgradePrompt from '@/components/UpgradePrompt';

/* ─────────────────────────────────────────────────────────────
   joinViaToken — called when user lands via an invite link
───────────────────────────────────────────────────────────── */
async function joinViaToken(token, u) {
  // Re-validate the invite link (guard against stale sessionStorage tokens)
  const { data: inv, error: invErr } = await supabase
    .from('invite_links')
    .select('*, workspaces(name, settings)')
    .eq('token', token)
    .eq('is_revoked', false)
    .maybeSingle();

  if (invErr || !inv) return { error: 'Invalid or expired invite link.' };
  if (inv.expires_at && new Date(inv.expires_at) < new Date())
    return { error: 'This invite link has expired.' };
  if (inv.max_uses !== null && inv.use_count >= inv.max_uses)
    return { error: 'This invite link has reached its maximum uses.' };

  // Idempotency — don't double-join
  const { data: existing } = await supabase
    .from('members')
    .select('id')
    .eq('user_id', u.id)
    .eq('workspace_id', inv.workspace_id)
    .maybeSingle();

  if (!existing) {
    const { error: mErr } = await supabase.from('members').insert({
      user_id:      u.id,
      workspace_id: inv.workspace_id,
      role:         'Member',
      is_founder:   false,
      full_name:    u.user_metadata?.full_name || u.email,
      team_id:      null,
    });
    if (mErr) return { error: mErr.message };
  }

  // Increment use_count (fire and forget)
  supabase
    .from('invite_links')
    .update({ use_count: (inv.use_count ?? 0) + 1 })
    .eq('id', inv.id)
    .then(() => {});

  return { workspaceName: inv.workspaces?.name };
}

/* ─────────────────────────────────────────────────────────────
   Main AppShell
───────────────────────────────────────────────────────────── */
const VALID_VIEWS = ['board', 'todos', 'journal', 'chat', 'files', 'wiki', 'time', 'calendar', 'dashboard', 'focus', 'habits', 'whiteboard', 'daily-logs', 'team-daily'];

export default function AppShell() {
  const router        = useRouter();
  const searchParams  = useSearchParams();

  // ── Auth
  const [user, setUser]               = useState(null);
  const [authLoading, setAuthLoading] = useState(true);

  // ── Multi-org memberships
  // Shape: [{ member, workspace, teams (all in ws), myTeams (user's teams) }]
  const [memberships, setMemberships] = useState([]);
  const [activeWsId, setActiveWsId]   = useState(null);

  // ── Per-workspace data (refreshed on activeWsId change)
  const [allMembers, setAllMembers]           = useState([]);
  const [teamMemberLinks, setTeamMemberLinks] = useState([]);
  // Broadcast channel ref — used to notify all workspace clients of team changes
  const teamSyncChRef = useRef(null);

  // ── Board state
  const [activeTeam, setActiveTeam]   = useState(null);
  const [tickets, setTickets]         = useState([]);
  const [boardLoading, setBoardLoading] = useState(false);

  // ── UI state
  const [selected, setSelected]       = useState(null);
  const [isNew, setIsNew]             = useState(false);
  const [dragId, setDragId]           = useState(null);
  const [filter, setFilter]           = useState('all');
  const [search, setSearch]           = useState('');
  const [saveState, setSaveState]     = useState('saved');
  const [toast, setToast]             = useState(null);
  const [showManage, setShowManage]   = useState(false);
  const [showCustomize, setShowCustomize] = useState(false);
  const [showAddWs, setShowAddWs]     = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [showNotifs, setShowNotifs]   = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [mainSidebarCollapsed, setMainSidebarCollapsed] = useState(false);
  const [sidebarHovered, setSidebarHovered] = useState(false);
  const sidebarHideTimer = useRef(null);
  const initialView = VALID_VIEWS.includes(searchParams?.get('view')) ? searchParams.get('view') : 'board';
  const [view, setView]               = useState(initialView);

  // ── Time tracking state
  const [activeTimer,   setActiveTimer]   = useState(null);  // running time_entry or null
  const [timeEntries,   setTimeEntries]   = useState([]);
  const [timeLoading,   setTimeLoading]   = useState(false);
  const [timerElapsed,  setTimerElapsed]  = useState(0);     // seconds, for global indicator

  // ── Focus Mode state
  const [focusSession,    setFocusSession]    = useState(null);   // active session or null
  const [memberFocusMap,  setMemberFocusMap]  = useState({});     // { [user_id]: { active, end_time } }

  // Sidebar is 68px wide — no need to collapse for any view
  const DUAL_SIDEBAR_VIEWS = [];
  const handleSetView = (newView) => {
    setView(newView);
    setSidebarOpen(false); // always close mobile drawer on navigation
    // Update URL so reload stays on the same tab
    const params = new URLSearchParams(window.location.search);
    params.set('view', newView);
    router.replace(`/app?${params.toString()}`, { scroll: false });
    if (DUAL_SIDEBAR_VIEWS.includes(newView)) {
      setMainSidebarCollapsed(true);
      setSidebarHovered(false);
    } else {
      setMainSidebarCollapsed(false);
      setSidebarHovered(false);
    }
  };
  // Hover reveal: in dual-sidebar views the sidebar peeks out on hover, hides after 5s on leave
  const isDualView = DUAL_SIDEBAR_VIEWS.includes(view);
  const sidebarEffectivelyCollapsed = mainSidebarCollapsed && !sidebarHovered;

  const handleSidebarMouseEnter = () => {
    if (!isDualView) return;
    clearTimeout(sidebarHideTimer.current);
    setSidebarHovered(true);
  };

  const handleSidebarMouseLeave = () => {
    if (!isDualView) return;
    sidebarHideTimer.current = setTimeout(() => {
      setSidebarHovered(false);
    }, 5000);
  };

  // ── Chat state
  const [chatChannels,      setChatChannels]      = useState([]);
  const [activeChannelId,   setActiveChannelId]   = useState(null);
  const [chatMessages,      setChatMessages]      = useState([]);
  const [chatLoading,       setChatLoading]       = useState(false);
  const [typingUsers,       setTypingUsers]       = useState([]);
  const [chatUnread,        setChatUnread]        = useState({});  // { [channelId]: count }
  const [todos,             setTodos]             = useState([]);  // shared ref for task conversion

  // ── Daily Wrap-Up state
  const [showWrapUp,        setShowWrapUp]        = useState(false);
  const [wrapUpDoneToday,   setWrapUpDoneToday]   = useState(false);
  const [yesterdaySummary,  setYesterdaySummary]  = useState(null);
  const [yesterdayPlan,     setYesterdayPlan]     = useState(null);
  const [showYesterdayCard, setShowYesterdayCard] = useState(false);
  const lastActivityRef    = useRef(Date.now());
  const wrapUpShownRef     = useRef(false);
  const INACTIVITY_MS      = 12 * 60 * 1000; // 12 minutes

  /* ── Derived from memberships + activeWsId ── */
  const activeMembership = memberships.find((m) => m.workspace?.id === activeWsId);
  const workspace  = activeMembership?.workspace  ?? null;
  const member     = activeMembership?.member     ?? null;
  const allTeams   = activeMembership?.teams      ?? [];   // every team in workspace

  // Derive myTeams DYNAMICALLY from live teamMemberLinks so it updates the instant
  // a founder assigns/removes this user from a team — no page refresh needed.
  const myTeams = member?.is_founder
    ? allTeams
    : allTeams.filter((t) =>
        teamMemberLinks.some((tm) => tm.user_id === user?.id && tm.team_id === t.id)
      );

  // Founders are never in team_members table but must always be available
  // for @mentions and ticket assignment in every team.
  const teamMembers = allMembers.filter((m) =>
    m.is_founder ||
    teamMemberLinks.some(
      (tm) => tm.user_id === m.user_id && tm.team_id === activeTeam?.id
    )
  );

  /* ── Permission helpers ── */
  // owner = is_founder; manager = permission_level 'manager'; employee = default; viewer = read-only
  const permLevel = member?.is_founder ? 'owner' : (member?.permission_level || 'employee');
  const canEdit   = permLevel !== 'viewer';           // viewers cannot create/edit tickets
  const canDelete = permLevel === 'owner' || permLevel === 'manager'; // only owner/manager can delete

  /* ── Effective COLS (respect workspace column-color customisation) ── */
  const effectiveCols = COLS.map((col) => ({
    ...col,
    color: workspace?.settings?.columnColors?.[col.id] ?? col.color,
  }));

  /* ─────────────────────────────────────────────────────────
     loadUserContext — builds memberships array from DB
  ───────────────────────────────────────────────────────── */
  const loadUserContext = useCallback(async (u, pendingInviteToken = null) => {
    setUser(u);

    // Handle invite token before fetching memberships
    if (pendingInviteToken) {
      const result = await joinViaToken(pendingInviteToken, u);
      if (result.error) {
        setToast({ msg: result.error, err: true });
      } else if (result.workspaceName) {
        setToast({ msg: `Joined ${result.workspaceName}! 🎉`, err: false });
      }
    }

    // Fetch all member rows for this user (one per workspace they belong to)
    const { data: memberRows } = await supabase
      .from('members')
      .select('*')
      .eq('user_id', u.id);

    if (!memberRows || memberRows.length === 0) {
      setAuthLoading(false);
      return; // → WorkspaceSetup renders
    }

    const wsIds = memberRows.map((m) => m.workspace_id);

    // Parallel fetch: workspaces, all teams in those workspaces, user's team memberships
    const [{ data: workspaces }, { data: allTeamsData }, { data: myTeamLinks }] =
      await Promise.all([
        supabase.from('workspaces').select('*').in('id', wsIds),
        supabase.from('teams').select('*').in('workspace_id', wsIds),
        supabase.from('team_members').select('*').eq('user_id', u.id),
      ]);

    const built = memberRows.map((mem) => {
      const ws     = workspaces?.find((w) => w.id === mem.workspace_id) ?? null;
      const wsTms  = allTeamsData?.filter((t) => t.workspace_id === mem.workspace_id) ?? [];
      const myTmIds = new Set(
        (myTeamLinks ?? [])
          .filter((tm) => tm.workspace_id === mem.workspace_id)
          .map((tm) => tm.team_id)
      );
      const myTms = mem.is_founder ? wsTms : wsTms.filter((t) => myTmIds.has(t.id));
      return { member: mem, workspace: ws, teams: wsTms, myTeams: myTms };
    });

    setMemberships(built);

    // Restore last active workspace or default to first
    const savedWsId = typeof window !== 'undefined'
      ? localStorage.getItem('orbit_active_ws')
      : null;
    const defaultMs = built.find((b) => b.workspace?.id === savedWsId) ?? built[0];
    const defaultWsId = defaultMs?.workspace?.id ?? null;
    setActiveWsId(defaultWsId);
    setActiveTeam(defaultMs?.myTeams?.[0] ?? null);
    setAuthLoading(false);
  }, []);

  /* ── Auth listener ── */
  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session?.user) loadUserContext(session.user);
      else setAuthLoading(false);
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (session?.user) {
        // Auto-save Google Calendar tokens when user signs in with Google
        if (event === 'SIGNED_IN' &&
            session.provider_token &&
            session.user.app_metadata?.provider === 'google') {
          fetch('/api/calendar/google/save-token', {
            method:  'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              userId:               session.user.id,
              providerToken:        session.provider_token,
              providerRefreshToken: session.provider_refresh_token ?? '',
              googleEmail:          session.user.email ?? '',
            }),
          }).catch(() => {}); // non-fatal — calendar sync will gracefully degrade
        }
        loadUserContext(session.user);
      } else {
        setUser(null);
        setMemberships([]);
        setActiveWsId(null);
        setAuthLoading(false);
      }
    });
    return () => subscription.unsubscribe();
  }, [loadUserContext]);

  /* ── Extension auto-connect: send full session when extension announces itself ── */
  useEffect(() => {
    if (!user) return;
    const sendAuth = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;
      window.postMessage({
        type: 'BOARDLY_AUTH',
        user: { id: user.id, email: user.email },
        session: {
          access_token: session.access_token,
          refresh_token: session.refresh_token,
          workspace_id: activeWsId,
        }
      }, '*');
    };
    sendAuth();
    const handler = (e) => { if (e.data?.type === 'BOARDLY_EXT_READY') sendAuth(); };
    window.addEventListener('message', handler);
    return () => window.removeEventListener('message', handler);
  }, [user, activeWsId]);

  /* ── Customization CSS injection ── */
  useEffect(() => {
    const color = workspace?.settings?.accentColor;
    if (color) {
      document.documentElement.style.setProperty('--accent', color);
      // derive accent-bg from the color with opacity
      document.documentElement.style.setProperty('--accent-bg', color + '22');
    }
    return () => {
      document.documentElement.style.removeProperty('--accent');
      document.documentElement.style.removeProperty('--accent-bg');
    };
  }, [workspace?.settings?.accentColor]);

  useEffect(() => {
    const theme = member?.settings?.theme ?? 'light';
    document.documentElement.setAttribute('data-theme', theme);
  }, [member?.settings?.theme]);

  /* ── Load per-workspace members + team links when workspace changes ── */
  /* Also subscribe to real-time changes so new members appear instantly   */
  useEffect(() => {
    if (!activeWsId) return;

    // Initial fetch
    Promise.all([
      supabase.from('members').select('*').eq('workspace_id', activeWsId),
      supabase.from('team_members').select('*').eq('workspace_id', activeWsId),
    ]).then(([{ data: mems }, { data: tmLinks }]) => {
      setAllMembers(mems ?? []);
      setTeamMemberLinks(tmLinks ?? []);
    });

    // Real-time: members table
    const membersCh = supabase
      .channel(`members:ws:${activeWsId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'members', filter: `workspace_id=eq.${activeWsId}` },
        (payload) => {
          if (payload.eventType === 'INSERT') {
            setAllMembers((prev) =>
              prev.some((m) => m.id === payload.new.id) ? prev : [...prev, payload.new]
            );
          }
          if (payload.eventType === 'UPDATE') {
            setAllMembers((prev) =>
              prev.map((m) => (m.id === payload.new.id ? payload.new : m))
            );
          }
          if (payload.eventType === 'DELETE') {
            setAllMembers((prev) => prev.filter((m) => m.id !== payload.old.id));
          }
        }
      )
      .subscribe();

    // Real-time: team_members table
    const tmCh = supabase
      .channel(`team_members:ws:${activeWsId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'team_members', filter: `workspace_id=eq.${activeWsId}` },
        (payload) => {
          if (payload.eventType === 'INSERT') {
            setTeamMemberLinks((prev) =>
              prev.some((tm) => tm.id === payload.new.id) ? prev : [...prev, payload.new]
            );
          }
          if (payload.eventType === 'DELETE') {
            setTeamMemberLinks((prev) => prev.filter((tm) => tm.id !== payload.old.id));
          }
          if (payload.eventType === 'UPDATE') {
            setTeamMemberLinks((prev) =>
              prev.map((tm) => (tm.id === payload.new.id ? payload.new : tm))
            );
          }
        }
      )
      .subscribe();

    // Broadcast channel — all workspace clients listen for team assignment changes.
    // Each client fetches only their OWN team_member rows (always allowed by RLS),
    // then merges them into the shared list — so the newly-assigned member updates
    // their sidebar instantly without needing any page refresh.
    const broadcastCh = supabase
      .channel(`team_sync:${activeWsId}`)
      .on('broadcast', { event: 'team_assignment_changed' }, () => {
        const userId = user?.id;
        if (!userId) return;
        supabase.from('team_members').select('*').eq('user_id', userId)
          .then(({ data: myRows }) => {
            const rows = (myRows ?? []).filter((tm) => tm.workspace_id === activeWsId);
            setTeamMemberLinks((prev) => [
              ...prev.filter((tm) => tm.user_id !== userId),
              ...rows,
            ]);
          });
      })
      .subscribe();
    teamSyncChRef.current = broadcastCh;

    return () => {
      supabase.removeChannel(membersCh);
      supabase.removeChannel(tmCh);
      supabase.removeChannel(broadcastCh);
      teamSyncChRef.current = null;
    };
  }, [activeWsId]);

  /* ── Real-time: watch THIS USER's own team_members rows ──────────────────
     The workspace-level subscription above covers founders who can see all rows.
     But a regular member may not see other users' rows under strict RLS, so we
     also subscribe filtered to their own user_id — this fires the instant a
     founder assigns them to a new team, updating the sidebar without any reload.
  ─────────────────────────────────────────────────────────────────────────── */
  useEffect(() => {
    if (!user || !activeWsId) return;

    const myTmCh = supabase
      .channel(`my_team_members:${user.id}:${activeWsId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'team_members', filter: `user_id=eq.${user.id}` },
        (payload) => {
          // Scope to active workspace — user_id filter can't filter workspace too
          const row = payload.new ?? payload.old;
          if (row?.workspace_id && row.workspace_id !== activeWsId) return;

          if (payload.eventType === 'INSERT') {
            setTeamMemberLinks((prev) =>
              prev.some((tm) => tm.id === payload.new.id) ? prev : [...prev, payload.new]
            );
          }
          if (payload.eventType === 'DELETE') {
            setTeamMemberLinks((prev) => prev.filter((tm) => tm.id !== payload.old.id));
          }
          if (payload.eventType === 'UPDATE') {
            setTeamMemberLinks((prev) =>
              prev.map((tm) => (tm.id === payload.new.id ? payload.new : tm))
            );
          }
        }
      )
      .subscribe();

    return () => supabase.removeChannel(myTmCh);
  }, [user?.id, activeWsId]);

  /* ── Notifications: initial fetch + realtime ── */
  useEffect(() => {
    if (!user) return;
    // Initial load
    supabase.from('notifications').select('*').eq('user_id', user.id)
      .order('created_at', { ascending: false }).limit(40)
      .then(({ data }) => setNotifications(data ?? []));

    // Realtime
    const ch = supabase.channel(`notifs:${user.id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${user.id}` },
        (payload) => setNotifications((prev) => [payload.new, ...prev])
      ).subscribe();
    return () => supabase.removeChannel(ch);
  }, [user]);

  /* ── Create notifications for @mentions ── */
  const notifyMentions = useCallback(async (commentText, ticketTitle, ticketId) => {
    if (!commentText) return;
    const lower = commentText.toLowerCase();
    // Match by checking if "@FullName" appears literally in the text (handles names with spaces)
    const mentioned = allMembers.filter((m) =>
      m.user_id !== user?.id &&
      m.full_name &&
      lower.includes('@' + m.full_name.toLowerCase())
    );
    if (!mentioned.length) return;
    const rows = mentioned.map((m) => ({
      user_id:      m.user_id,
      workspace_id: activeWsId,
      ticket_id:    ticketId ?? null,
      type:         'mention',
      message:      `${member?.full_name || 'Someone'} mentioned you in "${ticketTitle || 'a ticket'}"`,
      from_name:    member?.full_name || null,
      from_avatar:  member?.settings?.avatar || null,
    }));
    await supabase.from('notifications').insert(rows);
  }, [allMembers, user, activeWsId, member]);

  /* ── Focus Mode: subscribe to workspace focus presence events ── */
  useEffect(() => {
    if (!activeWsId) return;
    const ch = supabase
      .channel('focus:' + activeWsId)
      .on('broadcast', { event: 'focus_started' }, ({ payload }) => {
        setMemberFocusMap((prev) => ({
          ...prev,
          [payload.user_id]: { active: true, end_time: payload.end_time },
        }));
      })
      .on('broadcast', { event: 'focus_ended' }, ({ payload }) => {
        setMemberFocusMap((prev) => ({
          ...prev,
          [payload.user_id]: { active: false },
        }));
      })
      .subscribe();
    return () => supabase.removeChannel(ch);
  }, [activeWsId]);

  /* ── Time Tracking: load entries + active timer on workspace change ── */
  useEffect(() => {
    if (!activeWsId || !user) return;
    setTimeLoading(true);
    setActiveTimer(null);
    setTimeEntries([]);

    Promise.all([
      // Recent completed entries (last 60 days)
      supabase
        .from('time_entries')
        .select('*')
        .eq('workspace_id', activeWsId)
        .eq('user_id', user.id)
        .eq('is_running', false)
        .gte('date', new Date(Date.now() - 60 * 24 * 3600 * 1000).toISOString().slice(0, 10))
        .order('date', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(200),
      // Check for a running timer
      supabase
        .from('time_entries')
        .select('*')
        .eq('workspace_id', activeWsId)
        .eq('user_id', user.id)
        .eq('is_running', true)
        .maybeSingle(),
    ]).then(([{ data: completed }, { data: running }]) => {
      setTimeEntries(completed ?? []);
      setActiveTimer(running ?? null);
      setTimeLoading(false);
    });

    // Realtime: watch own time_entries
    const timeCh = supabase
      .channel(`time_entries:${user.id}:${activeWsId}`)
      .on('postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'time_entries', filter: `user_id=eq.${user.id}` },
        (payload) => {
          if (payload.new.workspace_id !== activeWsId) return;
          if (payload.new.is_running) {
            setActiveTimer(payload.new);
          } else {
            setTimeEntries(prev => [payload.new, ...prev.filter(e => e.id !== payload.new.id)]);
          }
        }
      )
      .on('postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'time_entries', filter: `user_id=eq.${user.id}` },
        (payload) => {
          if (payload.new.workspace_id !== activeWsId) return;
          if (payload.new.is_running) {
            setActiveTimer(payload.new);
          } else {
            // Timer stopped or entry edited
            setActiveTimer(prev => prev?.id === payload.new.id ? null : prev);
            setTimeEntries(prev => {
              const exists = prev.some(e => e.id === payload.new.id);
              if (exists) return prev.map(e => e.id === payload.new.id ? payload.new : e);
              return [payload.new, ...prev];
            });
          }
        }
      )
      .on('postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'time_entries', filter: `user_id=eq.${user.id}` },
        (payload) => {
          setActiveTimer(prev => prev?.id === payload.old.id ? null : prev);
          setTimeEntries(prev => prev.filter(e => e.id !== payload.old.id));
        }
      )
      .subscribe();

    return () => supabase.removeChannel(timeCh);
  }, [activeWsId, user]);

  /* ── Timer elapsed counter (global, for topbar indicator) ── */
  useEffect(() => {
    if (!activeTimer?.is_running || !activeTimer?.started_at) { setTimerElapsed(0); return; }
    const calc = () => setTimerElapsed(Math.floor((Date.now() - new Date(activeTimer.started_at).getTime()) / 1000));
    calc();
    const iv = setInterval(calc, 1000);
    return () => clearInterval(iv);
  }, [activeTimer]);

  /* ── Timer callbacks (passed down to TimerButton + TimeTrackerView) ── */
  const handleTimerStart = useCallback((entry) => {
    setActiveTimer(entry);
  }, []);

  const handleTimerStop = useCallback((entry) => {
    setActiveTimer(null);
    if (entry && !entry.is_running) {
      setTimeEntries(prev => {
        const exists = prev.some(e => e.id === entry.id);
        if (exists) return prev.map(e => e.id === entry.id ? entry : e);
        return [entry, ...prev];
      });
    }
  }, []);

  /* ── Load chat channels when workspace changes ── */
  useEffect(() => {
    if (!activeWsId || !user) return;
    setChatChannels([]);
    setActiveChannelId(null);
    setChatMessages([]);
    setChatUnread({});

    supabase
      .from('chat_channels')
      .select('*, chat_channel_members(user_id)')
      .eq('workspace_id', activeWsId)
      .eq('is_archived', false)
      .order('created_at', { ascending: true })
      .then(({ data }) => {
        if (!data) return;
        setChatChannels(data);
        // Pick first public channel by default when switching to chat view
        const firstPublic = data.find(c => c.type === 'public');
        if (firstPublic) setActiveChannelId(firstPublic.id);
      });

    // Realtime: new channels created by anyone in workspace
    const chCh = supabase
      .channel(`chat_channels:ws:${activeWsId}`)
      .on('postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'chat_channels', filter: `workspace_id=eq.${activeWsId}` },
        async (payload) => {
          // Fetch members so DM partner names resolve correctly
          const { data: members } = await supabase
            .from('chat_channel_members')
            .select('user_id')
            .eq('channel_id', payload.new.id);
          setChatChannels(prev => prev.some(c => c.id === payload.new.id)
            ? prev
            : [...prev, { ...payload.new, chat_channel_members: members ?? [] }]
          );
        }
      ).subscribe();

    return () => supabase.removeChannel(chCh);
  }, [activeWsId, user?.id]);

  /* ── Load messages when activeChannelId changes ── */
  useEffect(() => {
    if (!activeChannelId || !user) return;
    setChatLoading(true);
    setChatMessages([]);

    supabase
      .from('chat_messages')
      .select('*, chat_reactions(*)')
      .eq('channel_id', activeChannelId)
      .eq('is_deleted', false)
      .is('thread_id', null)
      .order('created_at', { ascending: false })
      .limit(50)
      .then(({ data }) => {
        setChatMessages((data ?? []).reverse());
        setChatLoading(false);
        // Save receipt AFTER loading messages so last_read_at is always >= latest message
        supabase.from('chat_read_receipts').upsert({
          channel_id:   activeChannelId,
          user_id:      user.id,
          workspace_id: activeWsId,
          last_read_at: new Date().toISOString(),
        }).then(() => {});
      });

    // Zero out immediately so badge clears without waiting for DB round-trip
    setChatUnread(prev => ({ ...prev, [activeChannelId]: 0 }));

    // Realtime: new messages in this channel
    const msgCh = supabase
      .channel(`chat_msg:${activeChannelId}`)
      .on('postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'chat_messages', filter: `channel_id=eq.${activeChannelId}` },
        (payload) => {
          if (payload.new.thread_id) return; // replies handled in ThreadPanel
          setChatMessages(prev => prev.some(m => m.id === payload.new.id) ? prev : [...prev, payload.new]);
          // Auto-mark read since user is in channel
          supabase.from('chat_read_receipts').upsert({
            channel_id: activeChannelId, user_id: user.id,
            workspace_id: activeWsId, last_read_at: new Date().toISOString(),
          }).then(() => {});
        }
      )
      .on('postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'chat_messages', filter: `channel_id=eq.${activeChannelId}` },
        (payload) => {
          setChatMessages(prev => prev.map(m => m.id === payload.new.id ? { ...m, ...payload.new } : m));
        }
      )
      .on('postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'chat_reactions', filter: `workspace_id=eq.${activeWsId}` },
        (payload) => {
          setChatMessages(prev => prev.map(m =>
            m.id === payload.new.message_id
              ? { ...m, chat_reactions: [...(m.chat_reactions || []), payload.new] }
              : m
          ));
        }
      )
      .on('postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'chat_reactions', filter: `workspace_id=eq.${activeWsId}` },
        (payload) => {
          setChatMessages(prev => prev.map(m =>
            m.id === payload.old.message_id
              ? { ...m, chat_reactions: (m.chat_reactions || []).filter(r => r.id !== payload.old.id) }
              : m
          ));
        }
      )
      .subscribe();

    return () => supabase.removeChannel(msgCh);
  }, [activeChannelId, user?.id, activeWsId]);

  /* ── Track unread counts for non-active channels ── */
  useEffect(() => {
    if (!chatChannels.length || !user || !activeWsId) return;
    const computeUnread = async () => {
      const { data: receipts } = await supabase
        .from('chat_read_receipts')
        .select('channel_id, last_read_at')
        .eq('user_id', user.id)
        .eq('workspace_id', activeWsId);
      const receiptMap = Object.fromEntries((receipts ?? []).map(r => [r.channel_id, r.last_read_at]));
      const counts = {};
      for (const ch of chatChannels) {
        if (ch.id === activeChannelId) { counts[ch.id] = 0; continue; }
        const { count } = await supabase
          .from('chat_messages')
          .select('id', { count: 'exact', head: true })
          .eq('channel_id', ch.id)
          .eq('is_deleted', false)
          .is('thread_id', null)
          .neq('user_id', user.id)  // own messages never count as unread
          .gt('created_at', receiptMap[ch.id] ?? '1970-01-01');
        counts[ch.id] = count ?? 0;
      }
      // Merge with existing state: don't overwrite channels already zeroed in this session
      setChatUnread(prev => {
        const next = { ...counts };
        // Keep 0 for channels the user has already visited (avoid race with async query)
        for (const id of Object.keys(prev)) {
          if (prev[id] === 0) next[id] = 0;
        }
        return next;
      });
    };
    computeUnread();
  }, [chatChannels.length, user?.id, activeWsId, activeChannelId]);

  /* ── Load tickets when activeTeam changes ── */
  useEffect(() => {
    if (!activeTeam) { setTickets([]); return; }
    setBoardLoading(true);
    supabase
      .from('tickets')
      .select('*')
      .eq('team_id', activeTeam.id)
      .order('created_at', { ascending: true })
      .then(({ data }) => {
        setTickets((data ?? []).map(normalizeTicket));
        setBoardLoading(false);
      });
  }, [activeTeam?.id]);

  /* ── Real-time subscription (scoped to active team) ── */
  useEffect(() => {
    if (!activeTeam) return;

    const channel = supabase
      .channel(`tickets:team:${activeTeam.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'tickets', filter: `team_id=eq.${activeTeam.id}` },
        (payload) => {
          if (payload.eventType === 'INSERT') {
            const t = normalizeTicket(payload.new);
            setTickets((prev) => (prev.some((x) => x.id === t.id) ? prev : [...prev, t]));
          }
          if (payload.eventType === 'UPDATE') {
            const t = normalizeTicket(payload.new);
            setTickets((prev) => prev.map((x) => (x.id === t.id ? t : x)));
          }
          if (payload.eventType === 'DELETE') {
            setTickets((prev) => prev.filter((x) => x.id !== payload.old.id));
          }
        }
      )
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [activeTeam?.id]);

  /* ── Real-time: members — new member joins workspace ── */
  useEffect(() => {
    if (!activeWsId) return;
    const channel = supabase
      .channel(`members:ws:${activeWsId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'members', filter: `workspace_id=eq.${activeWsId}` },
        (payload) => {
          setAllMembers((prev) => {
            if (prev.some((m) => m.id === payload.new.id)) return prev;
            return [...prev, payload.new];
          });
        }
      )
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [activeWsId]);

  /* ── Real-time: team_members (scoped to active workspace) ── */
  // When a founder adds/removes anyone from a team, ALL users in the workspace
  // receive the event and refresh their teamMemberLinks — so myTeams recalculates
  // immediately for the person who was just assigned.
  useEffect(() => {
    if (!activeWsId) return;

    const channel = supabase
      .channel(`team_members:ws:${activeWsId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'team_members', filter: `workspace_id=eq.${activeWsId}` },
        () => {
          // Re-fetch the full list so local state is always accurate
          supabase
            .from('team_members')
            .select('*')
            .eq('workspace_id', activeWsId)
            .then(({ data }) => setTeamMemberLinks(data ?? []));
        }
      )
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [activeWsId]);

  /* ── Daily Wrap-Up: inactivity trigger + yesterday card ── */
  useEffect(() => {
    if (!user || !activeWsId) return;

    // Fetch yesterday's summary + plan on load
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const yDate = yesterday.toISOString().slice(0, 10);
    const today  = new Date().toISOString().slice(0, 10);

    // Check if already done today
    supabase
      .from('daily_summaries')
      .select('id')
      .eq('user_id', user.id)
      .eq('workspace_id', activeWsId)
      .eq('date', today)
      .maybeSingle()
      .then(({ data }) => { if (data) setWrapUpDoneToday(true); });

    // Fetch yesterday's data for the "Yesterday → Today" card
    Promise.all([
      supabase.from('daily_summaries').select('*').eq('user_id', user.id).eq('workspace_id', activeWsId).eq('date', yDate).maybeSingle(),
      supabase.from('daily_plans').select('*').eq('user_id', user.id).eq('workspace_id', activeWsId).eq('date', today).maybeSingle(),
    ]).then(([{ data: sum }, { data: plan }]) => {
      if (sum || plan) {
        setYesterdaySummary(sum);
        setYesterdayPlan(plan);
        const dismissed = sessionStorage.getItem('yesterday_card_dismissed');
        if (!dismissed) setShowYesterdayCard(true);
      }
    });

    // Inactivity detection — show prompt after 12 min if after 4pm
    const resetActivity = () => { lastActivityRef.current = Date.now(); };
    window.addEventListener('mousemove', resetActivity, { passive: true });
    window.addEventListener('keydown',   resetActivity, { passive: true });
    window.addEventListener('click',     resetActivity, { passive: true });

    const inactivityTimer = setInterval(() => {
      if (!wrapUpShownRef.current && !wrapUpDoneToday) {
        if (Date.now() - lastActivityRef.current > INACTIVITY_MS) {
          wrapUpShownRef.current = true;
          setShowWrapUp(true);
        }
      }
    }, 60000);

    return () => {
      window.removeEventListener('mousemove', resetActivity);
      window.removeEventListener('keydown',   resetActivity);
      window.removeEventListener('click',     resetActivity);
      clearInterval(inactivityTimer);
    };
  }, [user?.id, activeWsId]);

  /* ── Workspace switcher ── */
  const switchWorkspace = (wsId) => {
    if (typeof window !== 'undefined') localStorage.setItem('orbit_active_ws', wsId);
    setActiveWsId(wsId);
    const ms = memberships.find((m) => m.workspace?.id === wsId);
    setActiveTeam(ms?.myTeams?.[0] ?? null);
    setTickets([]);
  };

  /* ── Ticket actions ── */
  const openNew = (status = 'todo') => {
    setSelected({
      id: uid(), title: '', description: '', assignee: null,
      priority: 'medium', dueDate: '', status, comments: [],
    });
    setIsNew(true);
  };
  const openTicket = (t)  => { setSelected({ ...t }); setIsNew(false); };
  const closeModal = ()   => setSelected(null);

  const saveTicket = async (t) => {
    setSaveState('saving');
    // Never send id on INSERT — tickets.id is bigint (DB auto-generates it).
    // Only send id on UPDATE via .eq('id', t.id).
    const row = {
      title:        t.title,
      description:  t.description,
      status:       t.status,
      priority:     t.priority,
      assignee:     t.assignee || null,
      due_date:     t.dueDate || null,
      comments:     t.comments,
      team_id:      activeTeam.id,
      workspace_id: workspace.id,
      created_by:   user.id,
    };

    let error;
    const newId = Date.now(); // used for new tickets and for assignment notification
    if (isNew) {
      // tickets.id is bigint with no DEFAULT — supply a numeric id client-side
      ({ error } = await supabase.from('tickets').insert({ ...row, id: newId }));
    } else {
      ({ error } = await supabase.from('tickets').update(row).eq('id', t.id));
    }

    if (error) {
      if (process.env.NODE_ENV === 'development') console.error('[saveTicket]', error);
      setToast({ msg: `Error: ${error.message}`, err: true });
      setSaveState('error');
    } else {
      setToast({ msg: isNew ? 'Ticket created ✓' : 'Saved ✓', err: false });
      setSaveState('saved');
      // Notify assignee when ticket is assigned or reassigned
      const prevAssignee = isNew ? null : selected?.assignee;
      if (t.assignee && t.assignee !== user?.id && t.assignee !== prevAssignee) {
        supabase.from('notifications').insert({
          user_id:      t.assignee,
          workspace_id: activeWsId,
          ticket_id:    isNew ? newId : t.id,
          type:         'assignment',
          message:      `${member?.full_name || 'Someone'} assigned you to "${t.title || 'a ticket'}"`,
          from_name:    member?.full_name || null,
          from_avatar:  member?.settings?.avatar || null,
        }).then(() => {});
      }
    }
  };

  const deleteTicket = async (id) => {
    const { error } = await supabase.from('tickets').delete().eq('id', id);
    if (error) setToast({ msg: 'Error deleting ticket', err: true });
    else setToast({ msg: 'Ticket deleted', err: false });
    // Realtime DELETE event will update local state
  };

  const handleDrop = async (colId) => {
    if (!dragId) return;
    const t = tickets.find((x) => x.id === dragId);
    if (!t || t.status === colId) { setDragId(null); return; }
    // Optimistic update for drag-drop latency
    setTickets((ts) => ts.map((x) => (x.id === dragId ? { ...x, status: colId } : x)));
    await supabase.from('tickets').update({ status: colId }).eq('id', dragId);
    setDragId(null);
  };

  /* ── Filtered ticket list ── */
  const visible = tickets.filter((t) => {
    if (filter === 'mine'    && t.assignee !== user?.id)     return false;
    if (filter === 'high'    && t.priority !== 'high')       return false;
    if (filter === 'overdue' && !isOD(t.dueDate, t.status)) return false;
    if (search && !t.title.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  /* ── Callback when ManageModal changes team memberships ── */
  // Only refresh teamMemberLinks — myTeams recalculates automatically from it,
  // and the realtime subscription on team_members will do this for remote users.
  const onTeamMembershipsChanged = () => {
    supabase.from('team_members').select('*').eq('workspace_id', activeWsId)
      .then(({ data }) => {
        setTeamMemberLinks(data ?? []);
        // Broadcast to all other clients so they re-fetch without reloading
        teamSyncChRef.current?.send({
          type: 'broadcast',
          event: 'team_assignment_changed',
          payload: {},
        });
      });
  };

  const onSettingsUpdated = (newWs, newMember) => {
    setMemberships((prev) =>
      prev.map((ms) =>
        ms.workspace?.id === activeWsId
          ? {
              ...ms,
              workspace: newWs ?? ms.workspace,
              member:    newMember ?? ms.member,
            }
          : ms
      )
    );
    // Also sync allMembers so Avatar shows the new photo immediately in comments
    if (newMember) {
      setAllMembers((prev) =>
        prev.map((m) => m.id === newMember.id ? { ...m, settings: newMember.settings } : m)
      );
    }
  };

  /* ── Apply plan from URL params (e.g. /app?plan=custom&features=chat,wiki) ──
     Runs when a user lands from the pricing page. Only founders can set the plan. */
  useEffect(() => {
    if (!workspace?.id || !member?.is_founder) return;
    const planParam     = searchParams?.get('plan');
    const featuresParam = searchParams?.get('features');
    if (!planParam || !['basic', 'pro', 'custom'].includes(planParam)) return;

    const newFeatures = planParam === 'custom' && featuresParam
      ? featuresParam.split(',').filter(Boolean)
      : undefined;

    const updatedSettings = {
      ...(workspace.settings ?? {}),
      plan: planParam,
      ...(newFeatures !== undefined ? { features: newFeatures } : {}),
    };

    supabase
      .from('workspaces')
      .update({ settings: updatedSettings })
      .eq('id', workspace.id)
      .select()
      .single()
      .then(({ data: updatedWs }) => {
        if (!updatedWs) return;
        setMemberships((prev) =>
          prev.map((ms) =>
            ms.workspace?.id === workspace.id ? { ...ms, workspace: updatedWs } : ms
          )
        );
        // Remove plan params from URL so a reload doesn't re-apply them
        const params = new URLSearchParams(window.location.search);
        params.delete('plan');
        params.delete('features');
        router.replace(`/app${params.toString() ? `?${params.toString()}` : ''}`, { scroll: false });
      });
  }, [workspace?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ── Feature access helper ── */
  const canAccess = useCallback(
    (featureId) => hasAccess(workspace, featureId),
    [workspace]
  );

  /* ─────────────────────────────────────────────────────────
     Render states
  ───────────────────────────────────────────────────────── */
  if (authLoading) return (
    <div className="loading" style={{ height: '100vh' }}>
      <div className="spinner" /><span>Loading…</span>
    </div>
  );

  if (!user) return (
    <AuthScreen onAuth={(u, token) => loadUserContext(u, token)} />
  );

  if (!member || !workspace) {
    // If there's a pending invite being processed, stay on the loading screen
    // instead of flashing WorkspaceSetup — joinViaToken is still in flight
    if (typeof window !== 'undefined' && sessionStorage.getItem('pending_invite_token')) {
      return (
        <div className="loading" style={{ height: '100vh' }}>
          <div className="spinner" /><span>Joining workspace…</span>
        </div>
      );
    }
    return <WorkspaceSetup user={user} onDone={() => loadUserContext(user)} />;
  }

  return (
    <div className="app">
      {/* Mobile sidebar backdrop */}
      {sidebarOpen && (
        <div className="sidebar-backdrop" onClick={() => setSidebarOpen(false)} />
      )}

      <Sidebar
        memberships={memberships}
        activeWsId={activeWsId}
        switchWorkspace={switchWorkspace}
        workspace={workspace}
        myTeams={myTeams}
        allMembers={allMembers}
        teamMemberLinks={teamMemberLinks}
        member={member}
        user={user}
        activeTeam={activeTeam}
        setActiveTeam={(t) => { setActiveTeam(t); handleSetView('board'); setSidebarOpen(false); }}
        setShowManage={setShowManage}
        setShowCustomize={setShowCustomize}
        setShowAddWs={setShowAddWs}
        isOpen={sidebarOpen}
        isCollapsed={sidebarEffectivelyCollapsed}
        isFloating={isDualView && sidebarHovered}
        onMouseEnter={isDualView ? handleSidebarMouseEnter : undefined}
        onMouseLeave={isDualView ? handleSidebarMouseLeave : undefined}
        onClose={() => setSidebarOpen(false)}
        view={view}
        setView={handleSetView}
        chatUnread={chatUnread}
        activeTimer={activeTimer}
        focusSession={focusSession}
        hasAccess={canAccess}
        onWrapUp={() => setShowWrapUp(true)}
        onThemeToggle={async () => {
          // Read current theme from DOM — most reliable source of truth
          const currentTheme = document.documentElement.getAttribute('data-theme') || 'light';
          const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
          // Apply immediately
          document.documentElement.setAttribute('data-theme', newTheme);
          // Persist to DB
          if (!member) return;
          const { data: updated } = await supabase
            .from('members')
            .update({ settings: { ...(member.settings ?? {}), theme: newTheme } })
            .eq('id', member.id)
            .select()
            .single();
          if (updated) {
            setMemberships((prev) => prev.map((ms) =>
              ms.workspace?.id === activeWsId
                ? { ...ms, member: { ...ms.member, settings: updated.settings } }
                : ms
            ));
          }
        }}
      />

      <div className="main">
        {/* ── Topbar ── */}
        <div className="topbar">
          <button className="hamburger" onClick={() => setSidebarOpen(o => !o)} aria-label="Toggle menu">
            <Menu />
          </button>
          {/* Desktop sidebar toggle — shown only when main sidebar is collapsed */}
          {mainSidebarCollapsed && (
            <button
              className="desk-sidebar-toggle"
              onClick={() => setMainSidebarCollapsed(false)}
              title="Show navigation"
            >
              <Menu size={16} />
            </button>
          )}
          <span className="topbar-title">
            {view === 'todos' ? 'My Tasks' : view === 'journal' ? 'Journal' : view === 'files' ? 'Files' : view === 'chat' ? 'Chat' : view === 'wiki' ? 'Wiki' : view === 'time' ? 'Time' : view === 'dashboard' ? 'Dashboard' : view === 'calendar' ? 'Calendar' : view === 'focus' ? 'Focus' : view === 'habits' ? 'Habits' : view === 'whiteboard' ? 'Whiteboard' : view === 'daily-logs' ? 'Daily Logs' : view === 'team-daily' ? 'Team Activity' : 'Board'}
          </span>
          {view === 'board' && activeTeam && <span className="topbar-team">{activeTeam.name}</span>}
          <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginLeft: 6 }}>
            <div className={`save-dot ${saveState}`} />
            <span className="topbar-label" style={{ fontSize: 10, color: 'var(--text3)', fontFamily: 'var(--mono)' }}>
              {saveState === 'saving' ? 'saving…' : saveState === 'error' ? 'error' : 'synced'}
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginLeft: 8 }}>
            <div className="rt-dot" title="Real-time active" />
            <span className="topbar-label" style={{ fontSize: 10, color: 'var(--text3)', fontFamily: 'var(--mono)' }}>live</span>
          </div>
          <div className="spacer" />
          {/* Active timer global indicator */}
          {activeTimer?.is_running && (
            <button
              className="active-timer-pill"
              onClick={() => handleSetView('time')}
              title="Go to Time Tracker"
            >
              <span className="active-timer-pill-dot" />
              <span>{fmtElapsed(timerElapsed)}</span>
            </button>
          )}
          {/* Wrap Up Day */}
          <button
            className="ibtn"
            onClick={() => setShowWrapUp(true)}
            title="Wrap up your day"
            style={{ padding: '4px 8px', borderRadius: 8 }}
          >
            <IconWrapUp size={16} />
          </button>
          {/* Bell */}
          <button
            className="ibtn notif-bell"
            onClick={() => setShowNotifs((o) => !o)}
            title="Notifications"
          >
            <Bell size={16} />
            {notifications.filter((n) => !n.is_read).length > 0 && (
              <span className="notif-badge">
                {notifications.filter((n) => !n.is_read).length > 9 ? '9+' : notifications.filter((n) => !n.is_read).length}
              </span>
            )}
          </button>
          {/* New Ticket + Manage — board view only */}
          {view === 'board' && (
            <>
              {member?.is_founder && (
                <button
                  className="ibtn topbar-manage-btn"
                  title="Manage Workspace"
                  onClick={() => setShowManage(true)}
                >
                  <Settings size={15} />
                  <span className="topbar-label" style={{ fontSize: 12, fontWeight: 600, marginLeft: 4 }}>Manage</span>
                </button>
              )}
              {canEdit && (
                <button className="btn btn-primary" onClick={() => openNew()} disabled={!activeTeam}>
                  <Plus /><span className="topbar-label"> New Ticket</span><span className="topbar-label-hidden">+</span>
                </button>
              )}
            </>
          )}
        </div>

        {/* ── Filter bar (board only) ── */}
        {view === 'board' && (
          <div className="filter-bar">
            <span className="filter-label">Filter</span>
            {['all', 'mine', 'high', 'overdue'].map((f) => (
              <button key={f} className={`fpill${filter === f ? ' on' : ''}`} onClick={() => setFilter(f)}>
                {f.charAt(0).toUpperCase() + f.slice(1)}
              </button>
            ))}
            <div className="search-wrap">
              <SearchI />
              <input
                className="search-input"
                placeholder="Search…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>
        )}

        {/* ── Main content ── */}
        {(() => {
          const featureId = viewToFeatureId(view);
          if (featureId && !canAccess(featureId)) {
            return <UpgradePrompt featureId={featureId} />;
          }
          return null;
        })()}
        {(!viewToFeatureId(view) || canAccess(viewToFeatureId(view))) && (view === 'whiteboard' ? (
          <WhiteboardView
            workspace={workspace}
            user={user}
            member={member}
            allMembers={allMembers}
            onConvertToTask={(stickyEl) => {
              setTodos(prev => [...prev, {
                id: crypto.randomUUID(),
                text: stickyEl.content?.text || 'Whiteboard task',
                is_done: false,
                priority: 'none',
                workspace_id: activeWsId,
                user_id: user?.id,
                created_at: new Date().toISOString(),
              }]);
              handleSetView('todos');
            }}
          />
        ) : view === 'habits' ? (
          <HabitsView
            workspace={workspace}
            user={user}
            member={member}
            allMembers={allMembers}
          />
        ) : view === 'focus' ? (
          <FocusMode
            user={user}
            workspaceId={activeWsId}
            workspaceName={workspace?.name}
            tickets={tickets}
            onClose={() => handleSetView('dashboard')}
          />
        ) : view === 'calendar' ? (
          <CalendarView
            workspaceId={activeWsId}
            userId={user?.id}
            member={member}
            allMembers={allMembers}
            tickets={tickets}
          />
        ) : view === 'dashboard' ? (
          <div style={{ height: '100%', overflowY: 'auto' }}>
            {showYesterdayCard && (
              <div style={{ padding: '20px 20px 0' }}>
                <YesterdayCard
                  summary={yesterdaySummary}
                  plan={yesterdayPlan}
                  onStartDay={() => setShowYesterdayCard(false)}
                  onDismiss={() => { sessionStorage.setItem('yesterday_card_dismissed', '1'); setShowYesterdayCard(false); }}
                />
              </div>
            )}
            <DashboardView
              workspaceId={activeWsId}
              userId={user?.id}
              member={member}
              allMembers={allMembers}
              allTeams={allTeams}
              teamMemberLinks={teamMemberLinks}
              timeEntries={timeEntries}
            />
          </div>
        ) : view === 'daily-logs' ? (
          <DailyLogsView user={user} workspaceId={activeWsId} />
        ) : view === 'team-daily' ? (
          <TeamDailyView
            user={user}
            workspaceId={activeWsId}
            member={member}
            allMembers={allMembers}
          />
        ) : view === 'time' ? (
          <TimeTrackerView
            workspaceId={activeWsId}
            userId={user?.id}
            member={member}
            allMembers={allMembers}
            tickets={tickets}
            activeTimer={activeTimer}
            onTimerStart={handleTimerStart}
            onTimerStop={handleTimerStop}
            timeEntries={timeEntries}
            setTimeEntries={setTimeEntries}
            timeLoading={timeLoading}
          />
        ) : view === 'todos' ? (
          <TodoView user={user} workspaceId={activeWsId} />
        ) : view === 'journal' ? (
          <JournalView user={user} workspaceId={activeWsId} />
        ) : view === 'wiki' ? (
          <WikiView
            workspace={workspace}
            user={user}
            member={member}
            allMembers={allMembers}
            tickets={tickets}
          />
        ) : view === 'files' ? (
          <FilesView
            workspace={workspace}
            user={user}
            member={member}
            allMembers={allMembers}
          />
        ) : view === 'chat' ? (
          <ChatView
            workspace={workspace}
            member={member}
            user={user}
            allMembers={allMembers}
            channels={chatChannels}
            setChannels={setChatChannels}
            activeChannelId={activeChannelId}
            setActiveChannelId={setActiveChannelId}
            messages={chatMessages}
            setMessages={setChatMessages}
            chatLoading={chatLoading}
            unreadCounts={chatUnread}
            setUnreadCounts={setChatUnread}
            typingUsers={typingUsers}
            setTypingUsers={setTypingUsers}
            onNotify={notifyMentions}
            tickets={tickets}
            todos={todos}
            setTodos={setTodos}
          />
        ) : boardLoading ? (
          <div className="loading"><div className="spinner" />Loading tickets…</div>
        ) : !activeTeam ? (
          <div className="loading">
            <span style={{ fontSize: 32 }}>👋</span>
            <span>You're not in any team yet.</span>
            <span style={{ fontSize: 12, color: 'var(--text3)' }}>Ask a founder to assign you to a team.</span>
          </div>
        ) : (
          <div className="board-wrap">
            <div className="board">
              {effectiveCols.map((col) => (
                <Column
                  key={col.id}
                  col={col}
                  tickets={visible.filter((t) => t.status === col.id)}
                  members={teamMembers}
                  onCardClick={openTicket}
                  onAddCard={() => openNew(col.id)}
                  onDragStart={(id) => setDragId(id)}
                  onDrop={handleDrop}
                />
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* ── Modals ── */}
      {selected && (
        <TicketModal
          ticket={selected}
          onClose={closeModal}
          onSave={saveTicket}
          onDelete={deleteTicket}
          isNew={isNew}
          teamMembers={teamMembers}
          currentUser={user}
          currentMember={member}
          onNotify={notifyMentions}
          activeTimer={activeTimer}
          onTimerStart={handleTimerStart}
          onTimerStop={handleTimerStop}
          workspaceId={activeWsId}
          canEdit={canEdit}
          canDelete={canDelete}
        />
      )}

      {showManage && workspace && (
        <ManageModal
          workspace={workspace}
          teams={allTeams}
          members={allMembers}
          teamMemberLinks={teamMemberLinks}
          member={member}
          user={user}
          onClose={() => setShowManage(false)}
          onTeamCreated={(t) =>
            setMemberships((prev) =>
              prev.map((ms) =>
                ms.workspace?.id === activeWsId
                  ? { ...ms, teams: [...ms.teams, t], myTeams: ms.member.is_founder ? [...ms.myTeams, t] : ms.myTeams }
                  : ms
              )
            )
          }
          onTeamDeleted={(teamId) => {
            setMemberships((prev) =>
              prev.map((ms) =>
                ms.workspace?.id === activeWsId
                  ? { ...ms, teams: ms.teams.filter((t) => t.id !== teamId), myTeams: ms.myTeams.filter((t) => t.id !== teamId) }
                  : ms
              )
            );
            if (activeTeam?.id === teamId) setActiveTeam(null);
          }}
          onTeamMembershipsChanged={onTeamMembershipsChanged}
          onMemberUpdated={(updatedMember) => {
            setAllMembers(prev => prev.map(m => m.id === updatedMember.id ? updatedMember : m));
          }}
          onWorkspaceDeleted={(wsId) => {
            setMemberships((prev) => prev.filter((ms) => ms.workspace?.id !== wsId));
            const remaining = memberships.filter((ms) => ms.workspace?.id !== wsId);
            if (remaining.length > 0) {
              setActiveWsId(remaining[0].workspace.id);
            } else {
              setActiveWsId(null);
            }
            setShowManage(false);
          }}
        />
      )}

      {showCustomize && (
        <CustomizeModal
          workspace={workspace}
          member={member}
          isMemberFounder={member?.is_founder}
          onClose={() => setShowCustomize(false)}
          onSaved={onSettingsUpdated}
        />
      )}

      {showAddWs && (
        <WorkspaceSetup
          user={user}
          isModal
          onDone={() => { setShowAddWs(false); loadUserContext(user); }}
          onCancel={() => setShowAddWs(false)}
        />
      )}

      {/* Notification panel — rendered at root so it's never clipped */}
      {showNotifs && (
        <NotificationPanel
          notifications={notifications}
          onClose={() => setShowNotifs(false)}
          onMarkRead={(id) => {
            supabase.from('notifications').update({ is_read: true }).eq('id', id).then(() => {
              setNotifications((prev) => prev.map((n) => n.id === id ? { ...n, is_read: true } : n));
            });
          }}
          onMarkAllRead={() => {
            const ids = notifications.filter((n) => !n.is_read).map((n) => n.id);
            if (!ids.length) return;
            supabase.from('notifications').update({ is_read: true }).in('id', ids).then(() => {
              setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
            });
          }}
          onClickNotif={(n) => {
            setShowNotifs(false);
            if (n.ticket_id) {
              const t = tickets.find((tk) => tk.id === n.ticket_id);
              if (t) { openTicket(t); }
            }
          }}
        />
      )}

      {toast && <Toast msg={toast.msg} err={toast.err} onDone={() => setToast(null)} />}

      {/* Daily Wrap-Up prompt / modal */}
      {showWrapUp && !wrapUpDoneToday && (
        <DailyWrapUp
          user={user}
          workspaceId={activeWsId}
          member={member}
          timeEntries={timeEntries}
          onClose={() => setShowWrapUp(false)}
          onDone={() => {
            setShowWrapUp(false);
            setWrapUpDoneToday(true);
            wrapUpShownRef.current = true;
            setToast({ msg: 'Day wrapped up! See you tomorrow. 🌙', err: false });
          }}
        />
      )}
    </div>
  );
}
