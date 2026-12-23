-- In-flight turns reserve quota. Only completed replies spend player allowance.
-- Rows from the original gateway retain their usage so an update cannot reset a day's caps.
alter table public.betrayals_live_turns
  drop constraint betrayals_live_turns_room_check,
  add constraint betrayals_live_turns_room_check check (room in ('private', 'table', 'conclave', 'alliance')),
  add column outcome text not null default 'delivered'
    check (outcome in ('pending', 'delivered', 'failed')),
  add column fingerprint text check (fingerprint ~ '^[0-9a-f]{64}$'),
  add column energy_cost integer not null default 0 check (energy_cost in (0, 1)),
  add column reply jsonb;

create index betrayals_live_reply_expiry on public.betrayals_live_turns (admitted_at)
  where reply is not null;
grant update on public.betrayals_live_turns to service_role;

create table public.betrayals_live_ad_claims (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references auth.users(id) on delete cascade,
  season_id text not null,
  game_day integer not null,
  ad_unit text not null check (ad_unit ~ '^[0-9]{10}$'),
  created_at timestamptz not null default clock_timestamp(),
  confirmed_at timestamptz,
  transaction_id text unique
);

create index betrayals_live_ad_claims_player on public.betrayals_live_ad_claims
  (player_id, created_at);
alter table public.betrayals_live_ad_claims enable row level security;
revoke all on public.betrayals_live_ad_claims from public, anon, authenticated;
grant select, insert, update on public.betrayals_live_ad_claims to service_role;

create function public.betrayals_live_reply_allowance(
  p_player uuid,
  p_season text,
  p_day integer,
  p_room text,
  p_after_vote boolean,
  p_initiative boolean,
  p_active_guests integer,
  p_can_spend_energy boolean,
  p_request text,
  p_fingerprint text,
  p_ad_unit text default null
) returns jsonb
language plpgsql security invoker set search_path = ''
as $$
declare
  free_limit constant integer := 5;
  utc_limit constant integer := 90;
  recent_turn interval := interval '45 seconds';
  measured_at timestamptz;
  utc_start timestamptz;
  existing public.betrayals_live_turns%rowtype;
  first_recent timestamptz;
  has_vip boolean;
  season_limit integer;
  game_limit integer;
  season_turns integer;
  day_turns integer;
  social_turns integer;
  initiatives integer;
  ad_rewards integer;
  ad_uses integer;
  ad_claim uuid;
  minute_attempts integer;
  player_utc_turns integer;
  project_utc_attempts integer;
  season_left integer;
  day_left integer;
  utc_left integer;
  energy_cost integer;
  reason text;
  retry_ms integer;
  usage jsonb;
begin
  if p_player is null or p_season is null or p_season !~ '^[a-zA-Z0-9._:-]{1,128}$'
    or p_day is null or p_day not between 1 and 1000
    or p_room is null or p_room not in ('private', 'table', 'conclave', 'alliance')
    or p_active_guests is null or p_active_guests not between 1 and 100
    or p_after_vote is null or (p_after_vote and p_room <> 'private')
    or p_initiative is null or (p_initiative and p_room <> 'conclave')
    or (p_request is not null and (p_request !~ '^[a-zA-Z0-9._:-]{1,128}$'
       or p_fingerprint is null or p_fingerprint !~ '^[0-9a-f]{64}$'))
    or (p_ad_unit is not null and (p_request is not null or p_ad_unit !~ '^[0-9]{10}$'))
  then
    raise exception 'Invalid Live Chat request';
  end if;

  -- Admission, settlement and rewarded claims share a short transaction lock.
  if p_request is not null or p_ad_unit is not null then
    perform pg_advisory_xact_lock(48099731);
  end if;
  measured_at := clock_timestamp();
  utc_start := date_trunc('day', measured_at, 'UTC');

  if p_request is not null then
    select * into existing from public.betrayals_live_turns
    where player_id = p_player and season_id = p_season and request_id = p_request;
    if found then
      if existing.fingerprint is distinct from p_fingerprint then
        return jsonb_build_object('kind', 'invalid');
      end if;
      if existing.outcome = 'delivered' and existing.admitted_at > measured_at - interval '1 hour' then
        return jsonb_build_object('kind', 'completed', 'reply', existing.reply);
      end if;
      if existing.outcome = 'pending' and existing.admitted_at > measured_at - recent_turn then
        return jsonb_build_object('kind', 'busy');
      end if;
      return jsonb_build_object('kind', 'failed');
    end if;
  end if;

  has_vip := public.live_chat_has_vip(p_player);
  season_limit := case when has_vip then 1500 else 200 end;
  game_limit := case
    when not has_vip then free_limit
    when p_active_guests >= 8 then 22
    when p_active_guests >= 5 then 18
    else 15 end;

  select count(*) into player_utc_turns
  from public.betrayals_live_turns
  where player_id = p_player and admitted_at >= utc_start and not initiative
    and (outcome = 'delivered' or (outcome = 'pending' and admitted_at > measured_at - recent_turn));
  -- Failed attempts still bound provider traffic. Include the minute before midnight.
  select count(*), min(admitted_at) into minute_attempts, first_recent
  from public.betrayals_live_turns
  where player_id = p_player and admitted_at > measured_at - interval '1 minute';

  select count(*), count(*) filter (where game_day = p_day and not initiative),
    count(*) filter (where game_day = p_day and room in ('private', 'alliance') and not initiative)
  into season_turns, day_turns, social_turns
  from public.betrayals_live_turns
  where player_id = p_player and season_id = p_season
    and (outcome = 'delivered' or (outcome = 'pending' and admitted_at > measured_at - recent_turn));
  select count(*) into initiatives from public.betrayals_live_turns
  where player_id = p_player and season_id = p_season and game_day = p_day and initiative;

  select count(*) into project_utc_attempts from public.betrayals_live_turns
  where admitted_at >= utc_start;

  select count(*) filter (where season_id = p_season and game_day = p_day),
    count(*) filter (where confirmed_at >= utc_start)
  into ad_rewards, ad_uses
  from public.betrayals_live_ad_claims where player_id = p_player and confirmed_at is not null;
  if has_vip then
    game_limit := game_limit + 3 * ad_rewards;
  end if;

  season_left := greatest(0, season_limit - season_turns);
  day_left := greatest(0, game_limit - day_turns);
  utc_left := greatest(0, utc_limit - player_utc_turns);
  energy_cost := case when has_vip and p_room in ('private', 'alliance') and social_turns >= free_limit then 1 else 0 end;
  reason := case
    when season_left = 0 then 'season'
    when project_utc_attempts >= 1200 then 'capacity'
    when p_initiative and initiatives > 0 then 'initiative'
    when not p_initiative and utc_left = 0 then 'utc-day'
    when not p_initiative and day_left = 0 then case when has_vip then 'day' else 'vip' end
    when minute_attempts >= 15 then 'rate'
    when not p_initiative and energy_cost > 0 and p_can_spend_energy is false then 'energy'
  end;
  if reason = 'rate' then
    retry_ms := greatest(1, ceil(extract(epoch from first_recent + interval '1 minute' - measured_at) * 1000)::integer);
  end if;
  usage := jsonb_build_object(
    'turnsLeft', case when reason = 'capacity' then 0 else least(day_left, utc_left, season_left) end,
    'powerLimit', game_limit,
    'seasonLeft', season_left,
    'seasonLimit', season_limit,
    'initiativeAvailable', p_room = 'conclave' and initiatives = 0
      and season_left > 0 and project_utc_attempts < 1200 and minute_attempts < 15,
    'reason', reason,
    'retryAfterMs', retry_ms,
    'energyCost', energy_cost,
    'replyAdAvailable', coalesce(reason = 'day' and ad_uses < 5, false)
  );

  if p_ad_unit is not null then
    if reason is distinct from 'day' or ad_uses >= 5 then
      return jsonb_build_object('kind', 'limit', 'usage', usage);
    end if;
    select id into ad_claim from public.betrayals_live_ad_claims
    where player_id = p_player and season_id = p_season and game_day = p_day
      and ad_unit = p_ad_unit and confirmed_at is null
      and created_at >= greatest(utc_start, measured_at - interval '30 minutes')
    order by created_at desc limit 1;
    if ad_claim is null then
      insert into public.betrayals_live_ad_claims (player_id, season_id, game_day, ad_unit)
      values (p_player, p_season, p_day, p_ad_unit) returning id into ad_claim;
    end if;
    return jsonb_build_object('kind', 'claim', 'id', ad_claim);
  end if;
  if p_request is null then
    return jsonb_build_object('kind', 'status', 'usage', usage);
  end if;
  if reason is not null then
    return jsonb_build_object('kind', 'limit', 'usage', usage);
  end if;

  -- Serialize Social admissions so a failed free turn cannot price a second turn as paid.
  if p_room in ('private', 'alliance') and exists (
    select 1 from public.betrayals_live_turns
    where player_id = p_player and season_id = p_season and game_day = p_day and room in ('private', 'alliance')
      and outcome = 'pending' and admitted_at > measured_at - recent_turn
  ) then
    return jsonb_build_object('kind', 'busy');
  end if;
  update public.betrayals_live_turns set reply = null
  where reply is not null and admitted_at <= measured_at - interval '1 hour';
  insert into public.betrayals_live_turns (
    player_id, season_id, request_id, game_day, room, after_vote, initiative,
    admitted_at, outcome, fingerprint, energy_cost
  ) values (p_player, p_season, p_request, p_day, p_room, p_after_vote, p_initiative,
    measured_at, 'pending', p_fingerprint, energy_cost);
  return jsonb_build_object('kind', 'admitted');
end;
$$;

create function public.betrayals_live_settle_reply(
  p_player uuid, p_season text, p_request text, p_reply jsonb
) returns jsonb
language plpgsql security invoker set search_path = ''
as $$
declare
  existing public.betrayals_live_turns%rowtype;
begin
  if p_reply is not null and (jsonb_typeof(p_reply) <> 'object' or pg_column_size(p_reply) > 8192) then
    raise exception 'Invalid Live Chat receipt';
  end if;
  perform pg_advisory_xact_lock(48099731);
  select * into existing from public.betrayals_live_turns
  where player_id = p_player and season_id = p_season and request_id = p_request;
  if not found then return null; end if;
  if existing.outcome <> 'pending' then return existing.reply; end if;
  if p_reply is not null and existing.admitted_at > clock_timestamp() - interval '45 seconds' then
    p_reply := p_reply || jsonb_build_object('energyCost', existing.energy_cost);
  else
    p_reply := null;
  end if;
  update public.betrayals_live_turns
  set outcome = case when p_reply is null then 'failed' else 'delivered' end, reply = p_reply
  where player_id = p_player and season_id = p_season and request_id = p_request;
  return p_reply;
end;
$$;

create function public.betrayals_live_confirm_ad(
  p_claim uuid, p_transaction text, p_ad_unit text
) returns boolean
language plpgsql security invoker set search_path = ''
as $$
declare
  claim public.betrayals_live_ad_claims%rowtype;
  measured_at timestamptz := clock_timestamp();
begin
  perform pg_advisory_xact_lock(48099731);
  select * into claim from public.betrayals_live_ad_claims where id = p_claim and ad_unit = p_ad_unit;
  if not found or p_transaction is null or p_transaction !~ '^[a-fA-F0-9]{16,128}$' then return false; end if;
  if claim.confirmed_at is not null then return claim.transaction_id = p_transaction; end if;
  if claim.created_at < measured_at - interval '30 minutes' then return false; end if;
  if exists (
    select 1 from public.betrayals_live_ad_claims where transaction_id = p_transaction
  ) or (
    select count(*) from public.betrayals_live_ad_claims
    where player_id = claim.player_id and confirmed_at >= date_trunc('day', measured_at, 'UTC')
  ) >= 5 then return false; end if;
  update public.betrayals_live_ad_claims set confirmed_at = measured_at, transaction_id = p_transaction
  where id = p_claim;
  return true;
end;
$$;

revoke all on function public.betrayals_live_reply_allowance(uuid, text, integer, text, boolean, boolean, integer, boolean, text, text, text)
  from public, anon, authenticated;
revoke all on function public.betrayals_live_settle_reply(uuid, text, text, jsonb) from public, anon, authenticated;
revoke all on function public.betrayals_live_confirm_ad(uuid, text, text) from public, anon, authenticated;
grant execute on function public.betrayals_live_reply_allowance(uuid, text, integer, text, boolean, boolean, integer, boolean, text, text, text)
  to service_role;
grant execute on function public.betrayals_live_settle_reply(uuid, text, text, jsonb) to service_role;
grant execute on function public.betrayals_live_confirm_ad(uuid, text, text) to service_role;

create or replace function public.live_chat_moderate(
  p_player uuid,
  p_request text default null,
  p_message text default null,
  p_violation boolean default false,
  p_check_repeat boolean default false
) returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  current_strikes integer;
  current_restore_count integer;
  prior_message text;
  prior_decision integer;
  moment timestamptz;
  decision integer := 0;
begin
  if p_request is null then
    select strikes into current_strikes from public.live_chat_safety_accounts
      where player_id = p_player;
    return case when current_strikes = 3 then 3 else 0 end;
  end if;
  if p_request !~ '^[0-9a-f]{64}$' or p_message is null or p_message !~ '^[0-9a-f]{64}$' then
    raise exception 'Invalid Live Chat attempt';
  end if;

  insert into public.live_chat_safety_accounts (player_id) values (p_player)
    on conflict (player_id) do nothing;
  select strikes, restore_count into current_strikes, current_restore_count
    from public.live_chat_safety_accounts where player_id = p_player for update;
  if current_strikes = 3 then
    return 3;
  end if;

  moment := pg_catalog.clock_timestamp();
  select message_hash, a.decision into prior_message, prior_decision
    from public.live_chat_safety_attempts a
    where player_id = p_player and request_hash = p_request;
  if found then
    return case when prior_message = p_message and prior_decision < 3 then prior_decision else 4 end;
  end if;

  -- Failed generations and retries do not count as repeated dialogue.
  if p_violation or (p_check_repeat and (
    select count(*) >= 2 from public.live_chat_safety_attempts a
    where a.player_id = p_player and a.restore_count = current_restore_count
      and a.message_hash = p_message and a.created_at > moment - interval '45 seconds'
      and exists (
        select 1 from public.betrayals_live_turns t
        where t.player_id = p_player and t.outcome = 'delivered'
          and t.admitted_at > moment - interval '1 minute'
          and a.request_hash = encode(sha256(convert_to(
            '["' || t.season_id || '","' || t.request_id || '"]', 'UTF8'
          )), 'hex')
      )
  )) then
    decision := current_strikes + 1;
    update public.live_chat_safety_accounts set strikes = decision where player_id = p_player;
  end if;

  -- Retain recent request decisions for safe retries; retain the account strike count independently.
  delete from public.live_chat_safety_attempts
    where player_id = p_player and created_at < moment - interval '1 day';
  insert into public.live_chat_safety_attempts
    (player_id, request_hash, message_hash, decision, created_at, restore_count)
    values (p_player, p_request, p_message, decision, moment, current_restore_count);
  return decision;
end;
$$;
