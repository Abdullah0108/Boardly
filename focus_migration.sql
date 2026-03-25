-- Focus sessions table
create table if not exists focus_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  workspace_id uuid references workspaces(id) on delete cascade not null,
  started_at timestamptz default now(),
  ended_at timestamptz,
  planned_duration int not null, -- minutes
  actual_duration int, -- minutes, set on end
  task_label text,
  strict_mode boolean default false,
  block_sites boolean default true,
  block_apps boolean default false,
  silence_notifications boolean default true,
  status text default 'active' check (status in ('active','completed','interrupted')),
  interruption_reason text,
  distractions_blocked int default 0,
  created_at timestamptz default now()
);

-- Focus settings (per user per workspace)
create table if not exists focus_settings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  workspace_id uuid references workspaces(id) on delete cascade not null,
  blocked_sites text[] default array['twitter.com','x.com','instagram.com','facebook.com','youtube.com','reddit.com','tiktok.com','netflix.com','twitch.tv'],
  blocked_apps text[] default array['Discord.exe','Slack.exe','Spotify.exe'],
  default_duration int default 25,
  strict_mode_default boolean default false,
  unique(user_id, workspace_id)
);

-- Distraction attempts log
create table if not exists focus_distractions (
  id uuid primary key default gen_random_uuid(),
  session_id uuid references focus_sessions(id) on delete cascade,
  user_id uuid references auth.users(id) on delete cascade,
  domain text,
  attempted_at timestamptz default now()
);

-- RLS
alter table focus_sessions enable row level security;
alter table focus_settings enable row level security;
alter table focus_distractions enable row level security;

create policy "Users manage own focus_sessions" on focus_sessions for all using (auth.uid() = user_id);
create policy "Users manage own focus_settings" on focus_settings for all using (auth.uid() = user_id);
create policy "Users manage own focus_distractions" on focus_distractions for all using (auth.uid() = user_id);

-- Allow teammates to see each other's active focus status (for presence)
create policy "Workspace members see active sessions" on focus_sessions for select
  using (exists (
    select 1 from members m where m.user_id = auth.uid() and m.workspace_id = focus_sessions.workspace_id
  ));
