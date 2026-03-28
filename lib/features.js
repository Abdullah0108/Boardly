/**
 * Feature definitions for Boardly's modular subscription system.
 *
 * Each feature maps to a sidebar `view` string.
 * Core features are always included at no cost.
 * Paid features are unlocked individually (custom plan) or via the pro preset.
 *
 * hasAccess(workspace, featureId):
 *   - No plan set      → true  (backward-compat for existing workspaces)
 *   - plan === 'pro'   → true  (all features)
 *   - plan === 'basic' → only core features
 *   - plan === 'custom'→ check workspace.settings.features array
 */

export const FEATURES = {
  // ── Core (always included, price: 0) ──────────────────────────────────────
  tickets: {
    id:          'tickets',
    label:       'Team Boards',
    description: 'Kanban boards, tickets, and team task management.',
    view:        'board',
    price:       0,
    core:        true,
  },
  dashboard: {
    id:          'dashboard',
    label:       'Dashboard',
    description: 'Workspace overview, activity feed, and analytics.',
    view:        'dashboard',
    price:       0,
    core:        true,
  },
  tasks: {
    id:          'tasks',
    label:       'My Tasks',
    description: 'Personal to-do list with priorities and due dates.',
    view:        'todos',
    price:       0,
    core:        true,
  },
  journal: {
    id:          'journal',
    label:       'Journal',
    description: 'Private daily journal with rich text entries.',
    view:        'journal',
    price:       0,
    core:        true,
  },

  // ── Paid ──────────────────────────────────────────────────────────────────
  chat: {
    id:          'chat',
    label:       'Chat',
    description: 'Real-time workspace messaging with channels and threads.',
    view:        'chat',
    price:       3,
    core:        false,
  },
  files: {
    id:          'files',
    label:       'Files',
    description: 'Shared file storage and document management.',
    view:        'files',
    price:       2,
    core:        false,
  },
  wiki: {
    id:          'wiki',
    label:       'Wiki',
    description: 'Collaborative knowledge base for your workspace.',
    view:        'wiki',
    price:       3,
    core:        false,
  },
  time: {
    id:          'time',
    label:       'Time Tracker',
    description: 'Log time against tickets and generate reports.',
    view:        'time',
    price:       3,
    core:        false,
  },
  calendar: {
    id:          'calendar',
    label:       'Calendar',
    description: 'Shared calendar with Google Calendar sync.',
    view:        'calendar',
    price:       2,
    core:        false,
  },
  focus: {
    id:          'focus',
    label:       'Focus Mode',
    description: 'Deep work sessions with presence broadcast to your team.',
    view:        'focus',
    price:       2,
    core:        false,
  },
  habits: {
    id:          'habits',
    label:       'Habits',
    description: 'Daily habit tracking and streaks.',
    view:        'habits',
    price:       2,
    core:        false,
  },
  whiteboard: {
    id:          'whiteboard',
    label:       'Whiteboard',
    description: 'Infinite canvas for visual brainstorming.',
    view:        'whiteboard',
    price:       3,
    core:        false,
  },
  daily_logs: {
    id:          'daily_logs',
    label:       'Daily Logs',
    description: 'Personal end-of-day summaries and next-day planning.',
    view:        'daily-logs',
    price:       2,
    core:        false,
  },
  team_activity: {
    id:          'team_activity',
    label:       'Team Activity',
    description: 'Team-wide daily standup and activity reports.',
    view:        'team-daily',
    price:       3,
    core:        false,
  },
};

/** Ordered list of all feature IDs */
export const FEATURE_IDS = Object.keys(FEATURES);

/** Core feature IDs (always free) */
export const CORE_FEATURE_IDS = FEATURE_IDS.filter((id) => FEATURES[id].core);

/** Paid feature IDs (add-ons) */
export const PAID_FEATURE_IDS = FEATURE_IDS.filter((id) => !FEATURES[id].core);

/** Plan presets */
export const PLANS = {
  basic: {
    id:       'basic',
    label:    'Starter',
    price:    0,
    features: CORE_FEATURE_IDS,
  },
  pro: {
    id:       'pro',
    label:    'Pro',
    price:    12,
    features: FEATURE_IDS,
  },
};

/**
 * Returns true if the workspace has access to a given feature.
 * Always returns true when no plan is set (backward compatibility).
 *
 * @param {object|null} workspace  workspace row with optional .settings JSONB
 * @param {string}      featureId  key from FEATURES
 * @returns {boolean}
 */
export function hasAccess(workspace, featureId) {
  if (!FEATURES[featureId]) return false;
  if (FEATURES[featureId].core) return true;

  const plan = workspace?.settings?.plan;
  if (!plan) return true;            // no plan set → full access (backward-compat)
  if (plan === 'pro') return true;
  if (plan === 'basic') return false; // core features already handled above
  if (plan === 'custom') {
    return (workspace.settings.features ?? []).includes(featureId);
  }
  return false;
}

/**
 * Maps a sidebar view string to its feature ID.
 * Returns null for views that have no feature gate (e.g. 'board' → null? No — 'board' → 'tickets').
 */
export function viewToFeatureId(view) {
  return FEATURE_IDS.find((id) => FEATURES[id].view === view) ?? null;
}
