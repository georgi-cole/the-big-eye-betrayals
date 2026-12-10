create table public.player_welcome_seasons (
  user_id uuid not null references auth.users(id) on delete cascade,
  game_id text not null check (game_id = 'betrayals'),
  season_id uuid not null,
  claimed_at timestamptz not null default now(),
  primary key (user_id, game_id),
  unique (game_id, season_id)
);

alter table public.player_welcome_seasons enable row level security;
revoke all on table public.player_welcome_seasons from anon, authenticated;
grant select, insert on table public.player_welcome_seasons to service_role;
