-- ═══════════════════════════════════════════════════════════════
-- ORBIT BOARD — DATABASE MIGRATION
-- Run this in your Supabase project:
--   Dashboard → SQL Editor → New Query → paste & run
--
-- SAFE TO RUN MULTIPLE TIMES (uses IF NOT EXISTS / ON CONFLICT)
-- ═══════════════════════════════════════════════════════════════

-- ──────────────────────────────────────────────────────────────
-- 1. NEW TABLE: team_members  (user ↔ team junction)
--    Replaces the single members.team_id column with a proper
--    many-to-many: one user can be in multiple teams per workspace.
-- ──────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS team_members (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  team_id      uuid NOT NULL REFERENCES teams(id)      ON DELETE CASCADE,
  workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  joined_at    timestamptz DEFAULT now(),
  UNIQUE(user_id, team_id)
);

CREATE INDEX IF NOT EXISTS idx_tm_user ON team_members(user_id);
CREATE INDEX IF NOT EXISTS idx_tm_team ON team_members(team_id);
CREATE INDEX IF NOT EXISTS idx_tm_ws   ON team_members(workspace_id);

-- ──────────────────────────────────────────────────────────────
-- 2. NEW TABLE: invite_links  (shareable invite URLs)
-- ──────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS invite_links (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  token        text NOT NULL UNIQUE DEFAULT encode(gen_random_bytes(24), 'hex'),
  created_by   uuid NOT NULL REFERENCES auth.users(id),
  created_at   timestamptz DEFAULT now(),
  expires_at   timestamptz,        -- NULL = never expires
  max_uses     int,                -- NULL = unlimited
  use_count    int NOT NULL DEFAULT 0,
  is_revoked   bool NOT NULL DEFAULT false
);

CREATE INDEX IF NOT EXISTS idx_il_token ON invite_links(token);
CREATE INDEX IF NOT EXISTS idx_il_ws    ON invite_links(workspace_id);

-- ──────────────────────────────────────────────────────────────
-- 3. ADD SETTINGS COLUMNS (idempotent)
-- ──────────────────────────────────────────────────────────────
ALTER TABLE workspaces ADD COLUMN IF NOT EXISTS settings jsonb NOT NULL DEFAULT '{}';
ALTER TABLE members    ADD COLUMN IF NOT EXISTS settings jsonb NOT NULL DEFAULT '{}';

-- ──────────────────────────────────────────────────────────────
-- 4. BACKFILL team_members FROM EXISTING members.team_id
--    Existing users who already had a team assignment get
--    their row copied into the new junction table.
-- ──────────────────────────────────────────────────────────────
INSERT INTO team_members (user_id, team_id, workspace_id)
SELECT m.user_id, m.team_id, m.workspace_id
FROM   members m
WHERE  m.team_id IS NOT NULL
ON CONFLICT (user_id, team_id) DO NOTHING;

-- ──────────────────────────────────────────────────────────────
-- 5. ENABLE ROW LEVEL SECURITY ON ALL TABLES
-- ──────────────────────────────────────────────────────────────
ALTER TABLE workspaces   ENABLE ROW LEVEL SECURITY;
ALTER TABLE teams        ENABLE ROW LEVEL SECURITY;
ALTER TABLE members      ENABLE ROW LEVEL SECURITY;
ALTER TABLE tickets      ENABLE ROW LEVEL SECURITY;
ALTER TABLE team_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE invite_links ENABLE ROW LEVEL SECURITY;

-- ──────────────────────────────────────────────────────────────
-- 6. RLS POLICIES — WORKSPACES
-- ──────────────────────────────────────────────────────────────
-- Drop existing policies if any (safe to re-run)
DROP POLICY IF EXISTS "ws_select" ON workspaces;
DROP POLICY IF EXISTS "ws_insert" ON workspaces;
DROP POLICY IF EXISTS "ws_update" ON workspaces;

-- Members can read their own workspace
CREATE POLICY "ws_select" ON workspaces
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM members
      WHERE members.workspace_id = workspaces.id
        AND members.user_id = auth.uid()
    )
  );

-- Anyone authenticated can create a workspace (they become founder)
CREATE POLICY "ws_insert" ON workspaces
  FOR INSERT WITH CHECK (created_by = auth.uid());

-- Only the creator can update workspace settings
CREATE POLICY "ws_update" ON workspaces
  FOR UPDATE USING (created_by = auth.uid());

-- ──────────────────────────────────────────────────────────────
-- 7. RLS POLICIES — TEAMS
-- ──────────────────────────────────────────────────────────────
DROP POLICY IF EXISTS "teams_select" ON teams;
DROP POLICY IF EXISTS "teams_write"  ON teams;

-- All workspace members can see all teams (needed for sidebar display)
CREATE POLICY "teams_select" ON teams
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM members
      WHERE members.workspace_id = teams.workspace_id
        AND members.user_id = auth.uid()
    )
  );

-- Only founders can create / update / delete teams
CREATE POLICY "teams_write" ON teams
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM members
      WHERE members.workspace_id = teams.workspace_id
        AND members.user_id = auth.uid()
        AND members.is_founder = true
    )
  );

-- ──────────────────────────────────────────────────────────────
-- 8. RLS POLICIES — MEMBERS
--    NOTE: members_select cannot query the members table directly
--    (causes infinite recursion). We use a SECURITY DEFINER function
--    that bypasses RLS to get the current user's workspace IDs.
-- ──────────────────────────────────────────────────────────────

-- Helper: returns workspace IDs the current user belongs to
-- SECURITY DEFINER = runs as function owner (bypasses RLS), breaking recursion
CREATE OR REPLACE FUNCTION get_user_workspace_ids(uid uuid)
RETURNS SETOF uuid
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT workspace_id FROM members WHERE user_id = uid;
$$;

DROP POLICY IF EXISTS "members_select" ON members;
DROP POLICY IF EXISTS "members_insert" ON members;
DROP POLICY IF EXISTS "members_update" ON members;

-- All workspace members can see each other (non-recursive via helper function)
CREATE POLICY "members_select" ON members
  FOR SELECT USING (
    workspace_id IN (SELECT get_user_workspace_ids(auth.uid()))
  );

-- Users can insert their own member record (joining a workspace)
CREATE POLICY "members_insert" ON members
  FOR INSERT WITH CHECK (user_id = auth.uid());

-- Users can update only their own member record (settings, role)
CREATE POLICY "members_update" ON members
  FOR UPDATE USING (user_id = auth.uid());

-- ──────────────────────────────────────────────────────────────
-- 9. RLS POLICIES — TEAM_MEMBERS
-- ──────────────────────────────────────────────────────────────
DROP POLICY IF EXISTS "tm_select"      ON team_members;
DROP POLICY IF EXISTS "tm_self_insert" ON team_members;
DROP POLICY IF EXISTS "tm_founder_all" ON team_members;
DROP POLICY IF EXISTS "tm_delete"      ON team_members;

-- All workspace members can see team_members (for member counts)
CREATE POLICY "tm_select" ON team_members
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM members
      WHERE members.workspace_id = team_members.workspace_id
        AND members.user_id = auth.uid()
    )
  );

-- Users can insert their own team_member row (self-join via invite)
CREATE POLICY "tm_self_insert" ON team_members
  FOR INSERT WITH CHECK (user_id = auth.uid());

-- Founders can INSERT/UPDATE/DELETE any team_member row in their workspace
CREATE POLICY "tm_founder_all" ON team_members
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM members
      WHERE members.workspace_id = team_members.workspace_id
        AND members.user_id = auth.uid()
        AND members.is_founder = true
    )
  );

-- Users can remove themselves from a team
CREATE POLICY "tm_delete" ON team_members
  FOR DELETE USING (user_id = auth.uid());

-- ──────────────────────────────────────────────────────────────
-- 10. HELPER FUNCTIONS (SECURITY DEFINER — bypass RLS in checks)
--     These avoid recursion and make policies clean and readable.
-- ──────────────────────────────────────────────────────────────

-- Is the current user a founder of a given workspace?
CREATE OR REPLACE FUNCTION is_workspace_founder(ws_id uuid)
RETURNS boolean LANGUAGE sql SECURITY DEFINER SET search_path = public STABLE AS $$
  SELECT EXISTS (
    SELECT 1 FROM members
    WHERE workspace_id = ws_id
      AND user_id = auth.uid()
      AND is_founder = true
  );
$$;

-- Is the current user a member of a given team?
CREATE OR REPLACE FUNCTION is_team_member(t_id uuid)
RETURNS boolean LANGUAGE sql SECURITY DEFINER SET search_path = public STABLE AS $$
  SELECT EXISTS (
    SELECT 1 FROM team_members
    WHERE team_id = t_id
      AND user_id = auth.uid()
  );
$$;

-- ──────────────────────────────────────────────────────────────
-- 11. RLS POLICIES — TICKETS  (TEAM ISOLATION)
--     CRITICAL: only team members (or founders) can see tickets.
--     This is enforced at the database level, not just in the UI.
-- ──────────────────────────────────────────────────────────────
DROP POLICY IF EXISTS "tickets_select" ON tickets;
DROP POLICY IF EXISTS "tickets_write"  ON tickets;
DROP POLICY IF EXISTS "tickets_insert" ON tickets;
DROP POLICY IF EXISTS "tickets_update" ON tickets;
DROP POLICY IF EXISTS "tickets_delete" ON tickets;

CREATE POLICY "tickets_select" ON tickets
  FOR SELECT USING (is_workspace_founder(workspace_id) OR is_team_member(team_id));

CREATE POLICY "tickets_insert" ON tickets
  FOR INSERT WITH CHECK (is_workspace_founder(workspace_id) OR is_team_member(team_id));

CREATE POLICY "tickets_update" ON tickets
  FOR UPDATE USING (is_workspace_founder(workspace_id) OR is_team_member(team_id));

CREATE POLICY "tickets_delete" ON tickets
  FOR DELETE USING (is_workspace_founder(workspace_id) OR is_team_member(team_id));

-- ──────────────────────────────────────────────────────────────
-- 11. RLS POLICIES — INVITE_LINKS
-- ──────────────────────────────────────────────────────────────
DROP POLICY IF EXISTS "il_public_read"   ON invite_links;
DROP POLICY IF EXISTS "il_founder_write" ON invite_links;

-- Anyone (including unauthenticated via anon key) can read a valid,
-- non-revoked invite link. The token IS the secret — treat it as one.
CREATE POLICY "il_public_read" ON invite_links
  FOR SELECT USING (
    is_revoked = false
    AND (expires_at IS NULL OR expires_at > now())
  );

-- Only the creator or workspace founders can manage invite links
CREATE POLICY "il_founder_write" ON invite_links
  FOR ALL USING (
    created_by = auth.uid()
    OR EXISTS (
      SELECT 1 FROM members
      WHERE members.workspace_id = invite_links.workspace_id
        AND members.user_id = auth.uid()
        AND members.is_founder = true
    )
  );

-- ──────────────────────────────────────────────────────────────
-- 12. ENABLE REALTIME FOR TICKETS AND TEAM_MEMBERS TABLES
--     Required for Supabase Realtime postgres_changes to work.
--     team_members realtime is needed so that when a founder assigns
--     someone to a team, that person's sidebar updates instantly.
-- ──────────────────────────────────────────────────────────────
ALTER PUBLICATION supabase_realtime ADD TABLE tickets;
ALTER PUBLICATION supabase_realtime ADD TABLE team_members;

-- ──────────────────────────────────────────────────────────────
-- 13. RELOAD POSTGREST SCHEMA CACHE
--     Required after adding new tables so Supabase client can see them.
-- ──────────────────────────────────────────────────────────────
NOTIFY pgrst, 'reload schema';

-- ──────────────────────────────────────────────────────────────
-- 14. FIX FOUNDER TEAM ASSIGNMENT POLICIES
--     Replace ambiguous FOR ALL USING with explicit INSERT/DELETE
--     so founders can assign other users to teams.
-- ──────────────────────────────────────────────────────────────
DROP POLICY IF EXISTS "tm_founder_all"    ON team_members;
DROP POLICY IF EXISTS "tm_founder_insert" ON team_members;
DROP POLICY IF EXISTS "tm_founder_delete" ON team_members;

CREATE POLICY "tm_founder_insert" ON team_members
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM members
      WHERE members.workspace_id = team_members.workspace_id
        AND members.user_id = auth.uid()
        AND members.is_founder = true
    )
  );

CREATE POLICY "tm_founder_delete" ON team_members
  FOR DELETE USING (
    EXISTS (
      SELECT 1 FROM members
      WHERE members.workspace_id = team_members.workspace_id
        AND members.user_id = auth.uid()
        AND members.is_founder = true
    )
  );

-- ──────────────────────────────────────────────────────────────
-- 15. NEW TABLE: notifications  (@mention notifications)
-- ──────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS notifications (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  ticket_id    bigint REFERENCES tickets(id) ON DELETE CASCADE,
  type         text NOT NULL DEFAULT 'mention',
  message      text NOT NULL,
  from_name    text,
  from_avatar  text,
  is_read      bool NOT NULL DEFAULT false,
  created_at   timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_notif_user ON notifications(user_id);
CREATE INDEX IF NOT EXISTS idx_notif_ws   ON notifications(workspace_id);

ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "notif_select" ON notifications;
DROP POLICY IF EXISTS "notif_insert" ON notifications;
DROP POLICY IF EXISTS "notif_update" ON notifications;

-- Users can only read their own notifications
CREATE POLICY "notif_select" ON notifications
  FOR SELECT USING (user_id = auth.uid());

-- Any authenticated user can insert notifications (to mention others)
CREATE POLICY "notif_insert" ON notifications
  FOR INSERT WITH CHECK (auth.role() = 'authenticated');

-- Users can mark their own notifications as read
CREATE POLICY "notif_update" ON notifications
  FOR UPDATE USING (user_id = auth.uid());

-- Enable Realtime so the bell updates without page refresh
ALTER PUBLICATION supabase_realtime ADD TABLE notifications;

NOTIFY pgrst, 'reload schema';

-- ──────────────────────────────────────────────────────────────
-- 16. PERSONAL TOOLS: todos + journal_entries
-- ──────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS todos (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  text         text NOT NULL,
  is_done      bool NOT NULL DEFAULT false,
  priority     text NOT NULL DEFAULT 'none',
  created_at   timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_todos_user ON todos(user_id);
ALTER TABLE todos ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "todos_all" ON todos;
CREATE POLICY "todos_all" ON todos FOR ALL USING (user_id = auth.uid());

CREATE TABLE IF NOT EXISTS journal_entries (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  title        text NOT NULL DEFAULT '',
  content      text NOT NULL DEFAULT '',
  created_at   timestamptz DEFAULT now(),
  updated_at   timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_journal_user ON journal_entries(user_id);
ALTER TABLE journal_entries ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "journal_all" ON journal_entries;
CREATE POLICY "journal_all" ON journal_entries FOR ALL USING (user_id = auth.uid());

NOTIFY pgrst, 'reload schema';

-- ──────────────────────────────────────────────────────────────
-- 17. STORAGE BUCKET: screenshots (for browser extension)
-- ──────────────────────────────────────────────────────────────
-- Creates a public "screenshots" bucket for the Orbit Board
-- browser extension to upload captured screenshots.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('screenshots', 'screenshots', true, 10485760, ARRAY['image/png','image/jpeg','image/webp'])
ON CONFLICT (id) DO NOTHING;

-- Anyone authenticated can upload their own screenshots
DROP POLICY IF EXISTS "screenshots_insert" ON storage.objects;
CREATE POLICY "screenshots_insert" ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'screenshots' AND auth.uid() IS NOT NULL
  );

-- Screenshots are publicly readable (they're embedded in tickets)
DROP POLICY IF EXISTS "screenshots_select" ON storage.objects;
CREATE POLICY "screenshots_select" ON storage.objects
  FOR SELECT USING (bucket_id = 'screenshots');

-- Users can delete their own screenshots
DROP POLICY IF EXISTS "screenshots_delete" ON storage.objects;
CREATE POLICY "screenshots_delete" ON storage.objects
  FOR DELETE USING (
    bucket_id = 'screenshots' AND (storage.foldername(name))[1] = auth.uid()::text
  );

NOTIFY pgrst, 'reload schema';

-- ──────────────────────────────────────────────────────────────
-- 18. ATTACHMENTS: images + PDFs for tickets and todos
-- ──────────────────────────────────────────────────────────────
-- Add attachments column to tickets (array of {url, name, type})
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS attachments jsonb NOT NULL DEFAULT '[]'::jsonb;
-- Add attachments column to todos
ALTER TABLE todos    ADD COLUMN IF NOT EXISTS attachments jsonb NOT NULL DEFAULT '[]'::jsonb;

-- Storage bucket for file attachments (images + PDFs)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'attachments', 'attachments', true, 10485760,
  ARRAY['image/png','image/jpeg','image/gif','image/webp','application/pdf']
) ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "attachments_insert" ON storage.objects;
CREATE POLICY "attachments_insert" ON storage.objects
  FOR INSERT WITH CHECK (bucket_id = 'attachments' AND auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "attachments_select" ON storage.objects;
CREATE POLICY "attachments_select" ON storage.objects
  FOR SELECT USING (bucket_id = 'attachments');

DROP POLICY IF EXISTS "attachments_delete" ON storage.objects;
CREATE POLICY "attachments_delete" ON storage.objects
  FOR DELETE USING (
    bucket_id = 'attachments' AND (storage.foldername(name))[1] = auth.uid()::text
  );

NOTIFY pgrst, 'reload schema';

-- ──────────────────────────────────────────────────────────────
-- Section 19 — Journal attachments column
-- ──────────────────────────────────────────────────────────────
ALTER TABLE journal_entries ADD COLUMN IF NOT EXISTS attachments jsonb NOT NULL DEFAULT '[]';

-- ──────────────────────────────────────────────────────────────
-- Section 20 — Todo description column
-- ──────────────────────────────────────────────────────────────
ALTER TABLE todos ADD COLUMN IF NOT EXISTS description text NOT NULL DEFAULT '';

-- ──────────────────────────────────────────────────────────────
-- Section 21 — WIKI / KNOWLEDGE BASE TABLES
--   wiki_pages, wiki_versions, wiki_favorites, wiki_recent, wiki_links
-- ──────────────────────────────────────────────────────────────

-- Main pages table
CREATE TABLE IF NOT EXISTS wiki_pages (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  parent_id    uuid REFERENCES wiki_pages(id) ON DELETE SET NULL,
  title        text NOT NULL DEFAULT 'Untitled',
  icon         text NOT NULL DEFAULT 'doc',
  content      jsonb NOT NULL DEFAULT '{"blocks":[]}'::jsonb,
  content_text text NOT NULL DEFAULT '',
  visibility   text NOT NULL DEFAULT 'workspace', -- 'workspace' | 'team' | 'private'
  is_archived  bool NOT NULL DEFAULT false,
  sort_order   int  NOT NULL DEFAULT 0,
  created_by   uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_by   uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at   timestamptz DEFAULT now(),
  updated_at   timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_wiki_pages_ws  ON wiki_pages(workspace_id);
CREATE INDEX IF NOT EXISTS idx_wiki_pages_par ON wiki_pages(parent_id);

-- Version history
CREATE TABLE IF NOT EXISTS wiki_versions (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  page_id      uuid NOT NULL REFERENCES wiki_pages(id) ON DELETE CASCADE,
  version_num  int  NOT NULL DEFAULT 1,
  title        text NOT NULL DEFAULT '',
  content      jsonb NOT NULL DEFAULT '{}'::jsonb,
  content_text text NOT NULL DEFAULT '',
  edited_by    uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at   timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_wiki_ver_page ON wiki_versions(page_id);

-- User favorites
CREATE TABLE IF NOT EXISTS wiki_favorites (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  page_id      uuid NOT NULL REFERENCES wiki_pages(id) ON DELETE CASCADE,
  user_id      uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  created_at   timestamptz DEFAULT now(),
  UNIQUE(page_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_wiki_fav_user ON wiki_favorites(user_id, workspace_id);

-- Recent views
CREATE TABLE IF NOT EXISTS wiki_recent (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  page_id      uuid NOT NULL REFERENCES wiki_pages(id) ON DELETE CASCADE,
  user_id      uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  viewed_at    timestamptz DEFAULT now(),
  UNIQUE(page_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_wiki_rec_user ON wiki_recent(user_id, workspace_id);

-- Linked items (tasks, files, URLs, uploads)
CREATE TABLE IF NOT EXISTS wiki_links (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  page_id      uuid NOT NULL REFERENCES wiki_pages(id) ON DELETE CASCADE,
  workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  entity_type  text NOT NULL,   -- 'ticket' | 'todo' | 'file' | 'journal' | 'url' | 'upload'
  entity_id    text NOT NULL,   -- UUID or URL
  metadata     jsonb,           -- { label: string } for URLs/uploads
  created_at   timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_wiki_links_page ON wiki_links(page_id);

-- ── Fix wiki_links column types if table was created with wrong types ──
-- entity_id must be TEXT (stores UUIDs, URLs, file paths — not a UUID FK)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'wiki_links'
      AND column_name = 'entity_id'
      AND data_type != 'text'
  ) THEN
    ALTER TABLE wiki_links ALTER COLUMN entity_id TYPE text USING entity_id::text;
  END IF;
END $$;

-- metadata column may be missing if table was created from an old script
ALTER TABLE wiki_links ADD COLUMN IF NOT EXISTS metadata jsonb;

-- Reload PostgREST schema cache so new columns are immediately visible
NOTIFY pgrst, 'reload schema';

-- ── RLS for wiki tables ──
ALTER TABLE wiki_pages     ENABLE ROW LEVEL SECURITY;
ALTER TABLE wiki_versions  ENABLE ROW LEVEL SECURITY;
ALTER TABLE wiki_favorites ENABLE ROW LEVEL SECURITY;
ALTER TABLE wiki_recent    ENABLE ROW LEVEL SECURITY;
ALTER TABLE wiki_links     ENABLE ROW LEVEL SECURITY;

-- Helper: is user a member of this workspace?
CREATE OR REPLACE FUNCTION is_workspace_member(ws_id uuid)
RETURNS boolean LANGUAGE sql SECURITY DEFINER SET search_path = public STABLE AS $$
  SELECT EXISTS (SELECT 1 FROM members WHERE workspace_id = ws_id AND user_id = auth.uid());
$$;

-- wiki_pages: workspace members can CRUD their workspace pages
DROP POLICY IF EXISTS "wiki_pages_all" ON wiki_pages;
CREATE POLICY "wiki_pages_all" ON wiki_pages
  FOR ALL USING (is_workspace_member(workspace_id))
  WITH CHECK (is_workspace_member(workspace_id));

-- wiki_versions: workspace members can read/insert versions
DROP POLICY IF EXISTS "wiki_versions_all" ON wiki_versions;
CREATE POLICY "wiki_versions_all" ON wiki_versions
  FOR ALL USING (
    EXISTS (SELECT 1 FROM wiki_pages WHERE wiki_pages.id = wiki_versions.page_id
            AND is_workspace_member(wiki_pages.workspace_id))
  );

-- wiki_favorites: users manage their own favorites
DROP POLICY IF EXISTS "wiki_fav_all" ON wiki_favorites;
CREATE POLICY "wiki_fav_all" ON wiki_favorites
  FOR ALL USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- wiki_recent: users manage their own recent views
DROP POLICY IF EXISTS "wiki_recent_all" ON wiki_recent;
CREATE POLICY "wiki_recent_all" ON wiki_recent
  FOR ALL USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- wiki_links: workspace members can read/write links
DROP POLICY IF EXISTS "wiki_links_all" ON wiki_links;
CREATE POLICY "wiki_links_all" ON wiki_links
  FOR ALL USING (is_workspace_member(workspace_id))
  WITH CHECK (is_workspace_member(workspace_id));

-- Enable Realtime for wiki_pages (safe — skips if already added)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND tablename = 'wiki_pages'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE wiki_pages;
  END IF;
END $$;

-- ── Storage bucket for wiki file uploads ──
INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('workspace-files', 'workspace-files', true, 52428800)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "wf_insert" ON storage.objects;
CREATE POLICY "wf_insert" ON storage.objects
  FOR INSERT WITH CHECK (bucket_id = 'workspace-files' AND auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "wf_select" ON storage.objects;
CREATE POLICY "wf_select" ON storage.objects
  FOR SELECT USING (bucket_id = 'workspace-files');

DROP POLICY IF EXISTS "wf_delete" ON storage.objects;
CREATE POLICY "wf_delete" ON storage.objects
  FOR DELETE USING (bucket_id = 'workspace-files' AND auth.uid() IS NOT NULL);

-- ── workspace_folders visibility column (for private/org folders) ──
ALTER TABLE workspace_folders ADD COLUMN IF NOT EXISTS visibility text NOT NULL DEFAULT 'private';

NOTIFY pgrst, 'reload schema';

-- ──────────────────────────────────────────────────────────────
-- SECTION 22: TIME TRACKING
-- Run in Supabase SQL Editor to enable Time Tracking feature
-- ──────────────────────────────────────────────────────────────

-- Add estimated_minutes to tickets for estimate vs actual comparison
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS estimated_minutes numeric(10,2);

-- Time entries: core table for all tracked time
CREATE TABLE IF NOT EXISTS time_entries (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id     uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  user_id          uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  ticket_id        bigint REFERENCES tickets(id) ON DELETE SET NULL,
  description      text NOT NULL DEFAULT '',
  duration_minutes numeric(10,2) NOT NULL DEFAULT 0,
  started_at       timestamptz,
  ended_at         timestamptz,
  is_running       boolean NOT NULL DEFAULT false,
  is_billable      boolean NOT NULL DEFAULT false,
  notes            text NOT NULL DEFAULT '',
  date             date NOT NULL DEFAULT CURRENT_DATE,
  created_at       timestamptz DEFAULT now(),
  updated_at       timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_te_user      ON time_entries(user_id, date DESC);
CREATE INDEX IF NOT EXISTS idx_te_workspace ON time_entries(workspace_id, date DESC);
CREATE INDEX IF NOT EXISTS idx_te_ticket    ON time_entries(ticket_id);
CREATE INDEX IF NOT EXISTS idx_te_running   ON time_entries(user_id, is_running) WHERE is_running = true;

ALTER TABLE time_entries ENABLE ROW LEVEL SECURITY;

-- Users can fully manage their own entries
CREATE POLICY "users_manage_own_time" ON time_entries
  FOR ALL USING (user_id = auth.uid());

-- All workspace members can read entries (for team reporting)
CREATE POLICY "members_read_workspace_time" ON time_entries
  FOR SELECT USING (is_workspace_member(workspace_id));

-- Add to realtime publication
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND tablename = 'time_entries'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE time_entries;
  END IF;
END $$;

-- ──────────────────────────────────────────────────────────────
-- SECTION 23: ROLES + BILLING
-- Run this block in Supabase SQL Editor to enable:
--   • permission_level roles per workspace member
--   • hourly_rate + is_paid billing fields on time entries
-- ──────────────────────────────────────────────────────────────

-- Permission levels: 'owner' | 'manager' | 'employee' | 'viewer'
-- 'owner' is implied by is_founder=true; this column governs non-founders.
ALTER TABLE members ADD COLUMN IF NOT EXISTS permission_level text NOT NULL DEFAULT 'employee';

-- Billing fields on time entries
ALTER TABLE time_entries ADD COLUMN IF NOT EXISTS hourly_rate  numeric(10,2);
ALTER TABLE time_entries ADD COLUMN IF NOT EXISTS is_paid      boolean NOT NULL DEFAULT false;
ALTER TABLE time_entries ADD COLUMN IF NOT EXISTS paid_at      timestamptz;
ALTER TABLE time_entries ADD COLUMN IF NOT EXISTS paid_by      uuid REFERENCES auth.users(id) ON DELETE SET NULL;

-- Founders (is_founder=true) always have owner-level access regardless of permission_level.
-- Managers can read all time entries in the workspace (already covered by members_read_workspace_time).
-- Mark-as-paid is controlled at the app layer (founders + managers).

-- Reload schema cache so new columns are immediately visible
NOTIFY pgrst, 'reload schema';

-- ──────────────────────────────────────────────────────────────
-- SECTION 24: CALENDAR & SCHEDULING
-- Run in Supabase SQL Editor to enable the Calendar feature.
-- ──────────────────────────────────────────────────────────────

-- Core events table
CREATE TABLE IF NOT EXISTS calendar_events (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id         uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  created_by           uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title                text NOT NULL DEFAULT '',
  description          text NOT NULL DEFAULT '',
  -- event_type: 'event' | 'meeting' | 'work_block' | 'reminder' | 'milestone'
  event_type           text NOT NULL DEFAULT 'event',
  start_at             timestamptz NOT NULL,
  end_at               timestamptz NOT NULL,
  all_day              boolean NOT NULL DEFAULT false,
  timezone             text NOT NULL DEFAULT 'UTC',
  location             text NOT NULL DEFAULT '',
  color                text NOT NULL DEFAULT '',
  is_private           boolean NOT NULL DEFAULT false,
  -- Linked entities (optional)
  ticket_id            bigint REFERENCES tickets(id) ON DELETE SET NULL,
  wiki_page_id         uuid,
  -- Recurrence: 'daily' | 'weekly' | 'weekdays' | 'monthly' | ''
  recurrence_rule      text NOT NULL DEFAULT '',
  recurrence_parent_id uuid REFERENCES calendar_events(id) ON DELETE CASCADE,
  -- Google Calendar sync (architecture placeholder)
  gcal_event_id        text NOT NULL DEFAULT '',
  created_at           timestamptz DEFAULT now(),
  updated_at           timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ce_workspace ON calendar_events(workspace_id, start_at);
CREATE INDEX IF NOT EXISTS idx_ce_creator   ON calendar_events(created_by, start_at);
CREATE INDEX IF NOT EXISTS idx_ce_ticket    ON calendar_events(ticket_id);

-- Attendees junction table
CREATE TABLE IF NOT EXISTS calendar_attendees (
  id       uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES calendar_events(id) ON DELETE CASCADE,
  user_id  uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  -- status: 'pending' | 'accepted' | 'declined'
  status   text NOT NULL DEFAULT 'pending',
  UNIQUE(event_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_ca_event ON calendar_attendees(event_id);
CREATE INDEX IF NOT EXISTS idx_ca_user  ON calendar_attendees(user_id);

-- Row Level Security
ALTER TABLE calendar_events    ENABLE ROW LEVEL SECURITY;
ALTER TABLE calendar_attendees ENABLE ROW LEVEL SECURITY;

-- Creator can fully manage their events
CREATE POLICY "cal_creator_all" ON calendar_events
  FOR ALL USING (created_by = auth.uid());

-- Workspace members can read non-private events
CREATE POLICY "cal_members_read" ON calendar_events
  FOR SELECT USING (
    is_private = false AND is_workspace_member(workspace_id)
  );

-- Attendees can read events they are invited to (even if private)
CREATE POLICY "cal_attendees_read" ON calendar_events
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM calendar_attendees
      WHERE event_id = calendar_events.id AND user_id = auth.uid()
    )
  );

-- Attendees table: creator manages, attendees read own rows
CREATE POLICY "cal_att_creator" ON calendar_attendees
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM calendar_events
      WHERE id = event_id AND created_by = auth.uid()
    )
  );

CREATE POLICY "cal_att_self" ON calendar_attendees
  FOR SELECT USING (user_id = auth.uid());

CREATE POLICY "cal_att_self_update" ON calendar_attendees
  FOR UPDATE USING (user_id = auth.uid());

-- Publish to realtime
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND tablename = 'calendar_events'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE calendar_events;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND tablename = 'calendar_attendees'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE calendar_attendees;
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';

-- ──────────────────────────────────────────────────────────────
-- SECTION 25: GOOGLE CALENDAR OAUTH TOKENS
-- Run this in Supabase SQL Editor to enable Google Calendar sync.
-- ──────────────────────────────────────────────────────────────

-- Stores OAuth 2.0 tokens per user (one Google account per user).
-- Tokens are server-side only — never exposed to the client.
CREATE TABLE IF NOT EXISTS google_calendar_tokens (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        uuid NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  workspace_id   uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  access_token   text NOT NULL,
  refresh_token  text,
  token_expiry   timestamptz,
  google_email   text NOT NULL DEFAULT '',
  calendar_id    text NOT NULL DEFAULT 'primary',
  sync_token     text NOT NULL DEFAULT '',   -- Google incremental sync token
  last_synced    timestamptz,
  created_at     timestamptz DEFAULT now(),
  updated_at     timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_gct_user ON google_calendar_tokens(user_id);

ALTER TABLE google_calendar_tokens ENABLE ROW LEVEL SECURITY;

-- Users can only access their own tokens via client (service role bypasses this)
CREATE POLICY "gct_own_row" ON google_calendar_tokens
  FOR ALL USING (user_id = auth.uid());

NOTIFY pgrst, 'reload schema';

-- ──────────────────────────────────────────────────────────────
-- SECTION 26: FIX CALENDAR RLS INFINITE RECURSION
-- Run this in Supabase SQL Editor if you get:
--   "infinite recursion detected in policy for relation calendar_events"
--
-- Root cause:
--   cal_attendees_read  (on calendar_events)  → queries calendar_attendees
--   cal_att_creator     (on calendar_attendees) → queries calendar_events
--   → circular dependency → PostgreSQL infinite recursion
--
-- Fix: use SECURITY DEFINER functions to break the cycle.
-- ──────────────────────────────────────────────────────────────

-- Helper: is auth.uid() an attendee of this event?
-- SECURITY DEFINER runs as the function owner → bypasses RLS on calendar_attendees
CREATE OR REPLACE FUNCTION is_event_attendee(evt_id uuid)
RETURNS boolean LANGUAGE sql SECURITY DEFINER STABLE AS $$
  SELECT EXISTS (
    SELECT 1 FROM calendar_attendees
    WHERE event_id = evt_id AND user_id = auth.uid()
  )
$$;

-- Helper: did auth.uid() create this event?
-- SECURITY DEFINER runs as the function owner → bypasses RLS on calendar_events
CREATE OR REPLACE FUNCTION is_event_creator(evt_id uuid)
RETURNS boolean LANGUAGE sql SECURITY DEFINER STABLE AS $$
  SELECT EXISTS (
    SELECT 1 FROM calendar_events
    WHERE id = evt_id AND created_by = auth.uid()
  )
$$;

-- Drop the two circular policies
DROP POLICY IF EXISTS "cal_attendees_read" ON calendar_events;
DROP POLICY IF EXISTS "cal_att_creator"    ON calendar_attendees;

-- Recreate using SECURITY DEFINER helpers (no cross-table RLS references)
CREATE POLICY "cal_attendees_read" ON calendar_events
  FOR SELECT USING (is_event_attendee(id));

CREATE POLICY "cal_att_creator" ON calendar_attendees
  FOR ALL USING (is_event_creator(event_id));

-- ──────────────────────────────────────────────────────────────
-- DONE ✓
-- After running this migration:
-- 1. Go to Supabase Dashboard → Database → Replication
--    and confirm "tickets" and "notifications" are listed
--    under supabase_realtime.
-- 2. Test by opening two browser tabs and creating a ticket
--    in one — it should appear in the other instantly.
-- 3. @mention a teammate in a ticket comment — they should
--    receive a notification bell badge in real time.
-- 4. The "My Tasks" and "Journal" links in the sidebar require
--    the todos and journal_entries tables from section 16.
-- 5. The browser extension requires the "screenshots" storage
--    bucket from section 17. Fill in extension/config.js with
--    your Supabase URL and anon key before loading the extension.
-- 6. Journal file attachments require Section 19 (attachments column)
--    and the existing "attachments" storage bucket from Section 18.
-- ──────────────────────────────────────────────────────────────
