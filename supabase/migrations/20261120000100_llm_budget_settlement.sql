begin;

create table public.llm_budget_reservations (
  id uuid primary key,
  day date not null references public.llm_daily_budget(day) on delete cascade,
  amount integer not null check (amount > 0),
  used integer check (used between 0 and amount)
);
alter table public.llm_budget_reservations enable row level security;
revoke all on public.llm_budget_reservations from public, anon, authenticated;
grant select, insert, update, delete on public.llm_budget_reservations to service_role;

create function public.reserve_generation_budget(p_id uuid, p_units integer, p_limit integer)
returns boolean language plpgsql set search_path = '' as $$
declare previous public.llm_budget_reservations; today date := (statement_timestamp() at time zone 'UTC')::date;
begin
  if p_id is null or p_units is null or p_limit is null or p_units < 1 or p_limit < 1 then return false; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_id::text, 0));
  select * into previous from public.llm_budget_reservations where id = p_id;
  if found then return previous.used is null and previous.amount = p_units and previous.day = today; end if;
  if not public.reserve_llm_budget(p_units, p_limit) then return false; end if;
  insert into public.llm_budget_reservations(id, day, amount) values (p_id, today, p_units);
  return true;
end $$;

create function public.settle_generation_budget(p_id uuid, p_used integer)
returns void language plpgsql set search_path = '' as $$
declare reservation public.llm_budget_reservations; billed integer;
begin
  if p_used is null or p_used < 0 then raise exception 'Invalid usage' using errcode = '22023'; end if;
  select * into reservation from public.llm_budget_reservations where id = p_id for update;
  if not found or reservation.used is not null then return; end if;
  billed := least(p_used, reservation.amount);
  update public.llm_daily_budget set reserved = reserved - (reservation.amount - billed)
    where day = reservation.day;
  update public.llm_budget_reservations set used = billed where id = p_id;
end $$;

revoke execute on function public.reserve_generation_budget(uuid, integer, integer),
  public.settle_generation_budget(uuid, integer) from public, anon, authenticated;
grant execute on function public.reserve_generation_budget(uuid, integer, integer),
  public.settle_generation_budget(uuid, integer) to service_role;

commit;
