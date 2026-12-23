-- Ledger amounts are millionths of a euro. Only the owner can authorize a grant.
create table public.betrayals_live_promo_grants (
  provider text primary key check (provider in ('gemini', 'openai')),
  project_id text,
  limit_micro_eur integer not null check (limit_micro_eur > 0),
  used_micro_eur bigint not null default 0 check (used_micro_eur >= 0),
  expires_at timestamptz not null,
  paused boolean not null default false,
  check (provider <> 'openai' or (project_id is not null and project_id ~ '^proj_[A-Za-z0-9]+$'))
);

create table public.betrayals_live_provider_attempts (
  id uuid primary key default gen_random_uuid(),
  provider text not null references public.betrayals_live_promo_grants(provider),
  reserved integer not null check (reserved > 0),
  settled boolean not null default false
);

alter table public.betrayals_live_promo_grants enable row level security;
alter table public.betrayals_live_provider_attempts enable row level security;
revoke all on public.betrayals_live_promo_grants, public.betrayals_live_provider_attempts
  from public, anon, authenticated;
grant select, update on public.betrayals_live_promo_grants to service_role;
grant select, insert, update on public.betrayals_live_provider_attempts to service_role;

create function public.betrayals_live_funded_providers()
returns jsonb language sql stable security invoker set search_path = ''
as $$
  select coalesce(jsonb_agg(provider), '[]'::jsonb) from public.betrayals_live_promo_grants
  where not paused and expires_at > now() and used_micro_eur < limit_micro_eur;
$$;

create function public.betrayals_live_reserve_provider(p_provider text, p_amount integer)
returns jsonb language plpgsql security invoker set search_path = ''
as $$
declare
  funded_project text;
  attempt_id uuid;
begin
  if p_amount is null or p_amount not between 1 and 1000000 then return null; end if;
  update public.betrayals_live_promo_grants set used_micro_eur = used_micro_eur + p_amount
  where provider = p_provider and not paused and expires_at > clock_timestamp()
    and used_micro_eur + p_amount <= limit_micro_eur
  returning project_id into funded_project;
  if not found then return null; end if;
  insert into public.betrayals_live_provider_attempts (provider, reserved)
  values (p_provider, p_amount) returning id into attempt_id;
  return jsonb_build_object('id', attempt_id, 'projectId', funded_project);
end;
$$;

create function public.betrayals_live_settle_provider(p_attempt uuid, p_cost integer, p_pause boolean)
returns boolean language plpgsql security invoker set search_path = ''
as $$
declare
  attempt public.betrayals_live_provider_attempts%rowtype;
begin
  if p_cost < 0 then return false; end if;
  update public.betrayals_live_provider_attempts set settled = true
  where id = p_attempt and not settled returning * into attempt;
  if not found then return false; end if;
  -- Unknown costs keep the reservation. A billing error or unexpected overrun stops future use.
  update public.betrayals_live_promo_grants set
    used_micro_eur = used_micro_eur - attempt.reserved + coalesce(p_cost, attempt.reserved),
    paused = paused or coalesce(p_pause, false) or coalesce(p_cost > attempt.reserved, false)
  where provider = attempt.provider;
  return true;
end;
$$;

revoke all on function public.betrayals_live_funded_providers() from public, anon, authenticated;
revoke all on function public.betrayals_live_reserve_provider(text, integer) from public, anon, authenticated;
revoke all on function public.betrayals_live_settle_provider(uuid, integer, boolean) from public, anon, authenticated;
grant execute on function public.betrayals_live_funded_providers() to service_role;
grant execute on function public.betrayals_live_reserve_provider(text, integer) to service_role;
grant execute on function public.betrayals_live_settle_provider(uuid, integer, boolean) to service_role;
