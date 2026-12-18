-- Store verified VIP ownership without retaining a receipt or a purchase token.
create table public.live_chat_vip_purchases (
  purchase_hash text primary key check (purchase_hash ~ '^[0-9a-f]{64}$'),
  player_id uuid not null references auth.users(id) on delete cascade,
  verified_at timestamptz not null default now()
);

create index live_chat_vip_player_idx on public.live_chat_vip_purchases (player_id, verified_at);
alter table public.live_chat_vip_purchases enable row level security;
revoke all on public.live_chat_vip_purchases from public, anon, authenticated;
grant select, insert, update on public.live_chat_vip_purchases to service_role;

create function public.live_chat_has_vip(p_player uuid) returns boolean
language sql stable security invoker set search_path = ''
as $$
  select exists (
    select 1 from public.live_chat_vip_purchases
    where player_id = p_player and verified_at > now() - interval '1 day'
  );
$$;

create function public.live_chat_record_vip(p_player uuid, p_purchase_hash text) returns boolean
language plpgsql security invoker set search_path = ''
as $$
begin
  insert into public.live_chat_vip_purchases (purchase_hash, player_id)
  values (p_purchase_hash, p_player)
  on conflict (purchase_hash) do update set verified_at = now()
  where live_chat_vip_purchases.player_id = excluded.player_id;
  return found;
end;
$$;

revoke all on function public.live_chat_has_vip(uuid) from public, anon, authenticated;
revoke all on function public.live_chat_record_vip(uuid, text) from public, anon, authenticated;
grant execute on function public.live_chat_has_vip(uuid) to service_role;
grant execute on function public.live_chat_record_vip(uuid, text) to service_role;

-- Apply the free-chat allowance within the existing atomic admission check.
create function public.betrayals_live_vip_allowance(
  p_player uuid,
  p_season text,
  p_day integer,
  p_room text,
  p_after_vote boolean,
  p_initiative boolean,
  p_request text
) returns jsonb
language plpgsql security invoker set search_path = ''
as $$
declare
  season_limit constant integer := 300;
  daily_limit constant integer := 30;
  free_chat_limit constant integer := 5;
  opening_unlock constant integer := 18;
  daily_unlock constant integer := 12;
  player_utc_limit constant integer := 300;
  project_utc_limit constant integer := 1200;
  measured_at timestamptz;
  utc_start timestamptz;
  existing timestamptz;
  first_recent timestamptz;
  season_turns integer;
  day_turns integer;
  player_chat_turns integer;
  free_chat_left integer;
  table_turns integer;
  evening_turns integer;
  conclave_turns integer;
  initiatives integer;
  has_vip boolean;
  minute_turns integer;
  player_utc_turns integer;
  project_utc_turns integer;
  season_left integer;
  day_left integer;
  unlocked_left integer;
  reserved integer := 0;
  turns_left integer;
  power_limit integer;
  reason text;
  retry_ms integer;
  usage jsonb;
begin
  if p_player is null or p_season is null or p_season !~ '^[a-zA-Z0-9._:-]{1,128}$'
    or p_day is null or p_day not between 1 and 1000
    or p_room is null or p_room not in ('private', 'table', 'conclave')
    or p_after_vote is null or (p_after_vote and p_room <> 'private')
    or p_initiative is null or (p_initiative and p_room = 'private')
    or (p_request is not null and p_request !~ '^[a-zA-Z0-9._:-]{1,128}$')
  then
    raise exception 'Invalid Live turn';
  end if;

  -- Keep the global admission count exact across concurrent Edge instances.
  -- The lock is held for this RPC only, while no provider request is in flight.
  if p_request is not null then
    perform pg_advisory_xact_lock(48099731);
  end if;
  measured_at := clock_timestamp();
  utc_start := date_trunc('day', measured_at, 'UTC');

  if p_request is not null then
    select admitted_at into existing from public.betrayals_live_turns
    where player_id = p_player and season_id = p_season and request_id = p_request;
    if found then
      return jsonb_build_object('kind', case
        when measured_at - existing < interval '15 seconds' then 'busy' else 'duplicate' end);
    end if;
  end if;

  select count(*), count(*) filter (where game_day = p_day),
    count(*) filter (where game_day = p_day and not initiative),
    count(*) filter (where game_day = p_day and room = 'table'),
    count(*) filter (where game_day = p_day and after_vote),
    count(*) filter (where game_day = p_day and room = 'conclave'),
    count(*) filter (where game_day = p_day and initiative)
  into season_turns, day_turns, player_chat_turns, table_turns, evening_turns, conclave_turns, initiatives
  from public.betrayals_live_turns
  where player_id = p_player and season_id = p_season;

  select count(*) filter (where admitted_at >= utc_start),
    count(*) filter (where admitted_at > measured_at - interval '1 minute'),
    min(admitted_at) filter (where admitted_at > measured_at - interval '1 minute')
  into player_utc_turns, minute_turns, first_recent
  from public.betrayals_live_turns
  where player_id = p_player
    and admitted_at >= least(utc_start, measured_at - interval '1 minute');

  select count(*) into project_utc_turns from public.betrayals_live_turns
  where admitted_at >= utc_start;

  season_left := greatest(0, season_limit - season_turns);
  day_left := greatest(0, daily_limit - day_turns);
  unlocked_left := greatest(0, least(season_limit, opening_unlock + (p_day - 1) * daily_unlock) - season_turns);
  if p_room = 'private' and not p_after_vote then
    reserved := greatest(0, 2 - table_turns);
  end if;
  if p_room = 'table' or (p_room = 'private' and not p_after_vote) then
    reserved := reserved + greatest(0, 2 - evening_turns);
  end if;
  if p_room <> 'conclave' and conclave_turns = 0 then
    reserved := reserved + 1;
  end if;
  power_limit := greatest(0, least(daily_limit, unlocked_left + day_turns) - reserved);
  turns_left := greatest(0, least(day_left, unlocked_left) - reserved);

  has_vip := public.live_chat_has_vip(p_player);
  free_chat_left := greatest(0, free_chat_limit - player_chat_turns);
  if not has_vip and not p_initiative then
    power_limit := least(power_limit, free_chat_limit);
    turns_left := least(turns_left, free_chat_left);
  end if;
  reason := case
    when season_left = 0 then 'season'
    when day_left = 0 then 'day'
    when unlocked_left = 0 then 'pace'
    when not has_vip and not p_initiative and free_chat_left = 0 then 'vip'
    when turns_left = 0 then 'room-reserve'
    when player_utc_turns >= player_utc_limit or project_utc_turns >= project_utc_limit then 'capacity'
    when minute_turns >= 15 then 'rate'
  end;
  if reason = 'rate' then
    retry_ms := greatest(1, ceil(extract(epoch from first_recent + interval '1 minute' - measured_at) * 1000)::integer);
  end if;

  usage := jsonb_build_object(
    'turnsLeft', case when reason = 'capacity' then 0 else turns_left end,
    'powerLimit', power_limit,
    'seasonLeft', season_left,
    'seasonLimit', season_limit,
    'initiativeAvailable', p_room = 'conclave' and initiatives = 0,
    'reason', reason,
    'retryAfterMs', retry_ms
  );
  if p_request is null then
    return jsonb_build_object('kind', 'status', 'usage', usage);
  end if;
  if reason is not null or (p_initiative and initiatives > 0) then
    return jsonb_build_object('kind', 'limit', 'usage', usage);
  end if;

  -- Keep accounting metadata only. Messages and generated replies stay out of Postgres.
  insert into public.betrayals_live_turns (
    player_id, season_id, request_id, game_day, room, after_vote, initiative, admitted_at
  ) values (p_player, p_season, p_request, p_day, p_room, p_after_vote, p_initiative, measured_at);
  return jsonb_build_object('kind', 'admitted');
end;
$$;

revoke all on function public.betrayals_live_vip_allowance(uuid, text, integer, text, boolean, boolean, text) from public, anon, authenticated;
grant execute on function public.betrayals_live_vip_allowance(uuid, text, integer, text, boolean, boolean, text) to service_role;
