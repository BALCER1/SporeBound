-- Global leaderboard
--
-- Paste this whole file into the Supabase SQL Editor and press Run.
-- It is safe to run more than once: it never deletes scores.
-- Run the accounts migration (20261110120000_accounts_and_names.sql) first.
--
-- What it does:
--   * leaderboard: one row per player with total damage, total floors and fastest win
--   * leaderboard_runs: the run each player is on now, with the server's own start time
--   * players cannot read or write either table directly. Row-level security is on and there are no
--     policies, so every direct query is refused. Everything goes through the three functions below.
--   * the country is a two-letter code (like PL) that Cloudflare, which sits in front of Supabase,
--     adds to each request. No address is stored.
--
-- The game runs in the player's browser, so a determined cheater can still send made-up numbers. The
-- checks in finish_run keep them possible: a run counts once, cannot be faster than the server's
-- clock saw, and has limits on floors and damage.
--
-- To remove a player's scores (replace the name):
--   delete from public.leaderboard where user_id =
--       (select id from public.profiles where lower(display_name) = lower('Some Name'));

begin;

create table if not exists public.leaderboard (
    user_id uuid primary key references public.profiles (id) on delete cascade,
    country text,
    damage bigint not null default 0,
    floors bigint not null default 0,
    win_ms bigint,
    updated_at timestamptz not null default now(),
    constraint leaderboard_country_check check (country ~ '^[A-Z]{2}$'),
    constraint leaderboard_numbers_check check (damage >= 0 and floors >= 0 and win_ms > 0)
);

create table if not exists public.leaderboard_runs (
    user_id uuid primary key references public.profiles (id) on delete cascade,
    run_id uuid not null default gen_random_uuid(),
    started_at timestamptz not null default now()
);

alter table public.leaderboard enable row level security;
alter table public.leaderboard_runs enable row level security;

revoke all on public.leaderboard from anon, authenticated;
revoke all on public.leaderboard_runs from anon, authenticated;

-- The caller's country: Cloudflare's header, or the code the game looked up if there is none.
-- XX (unknown) and T1 (Tor) are not countries.
create or replace function public.caller_country(p_fallback text)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
    code text;
begin
    begin
        code := upper(nullif(current_setting('request.headers', true), '')::json->>'cf-ipcountry');
    exception when others then
        code := null;
    end;
    if code is null or code !~ '^[A-Z]{2}$' or code = 'XX' then
        code := upper(p_fallback);
    end if;
    if code is null or code !~ '^[A-Z]{2}$' or code = 'XX' then
        return null;
    end if;
    return code;
end;
$$;

-- Starts the clock for the caller's run and returns the run's id. A new run replaces the old one.
create or replace function public.start_run()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
    uid uuid := auth.uid();
    rid uuid := gen_random_uuid();
begin
    if uid is null then
        raise exception 'not_signed_in' using errcode = '28000';
    end if;
    perform public.ensure_profile();
    insert into public.leaderboard_runs (user_id, run_id, started_at)
    values (uid, rid, now())
    on conflict (user_id) do update set run_id = excluded.run_id, started_at = excluded.started_at;
    return rid;
end;
$$;

-- Adds a finished run to the caller's row. Raises 'run_unknown' if the run was not started or was
-- already counted, and 'run_invalid' if the numbers are not possible.
create or replace function public.finish_run(
    p_run uuid,
    p_damage bigint,
    p_floors int,
    p_won boolean,
    p_ms bigint,
    p_country text default null
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
    max_floors constant int := 11;            -- CONFIG.stages - 1 in js/config.js (the start room is not a floor)
    max_damage constant bigint := 1000000;    -- far above what one run's enemies have in health
    uid uuid := auth.uid();
    began timestamptz;
    elapsed bigint;
    win bigint;
begin
    if uid is null then
        raise exception 'not_signed_in' using errcode = '28000';
    end if;

    delete from public.leaderboard_runs
    where user_id = uid and run_id = p_run
    returning started_at into began;
    if began is null then
        raise exception 'run_unknown';
    end if;

    elapsed := (extract(epoch from now() - began) * 1000)::bigint;
    if p_damage is null or p_damage not between 0 and max_damage
        or p_floors is null or p_floors not between 0 and max_floors
        or elapsed < p_floors * 3000 then
        raise exception 'run_invalid';
    end if;

    if coalesce(p_won, false) then
        if p_floors < max_floors or p_ms is null or p_ms <= 0 then
            raise exception 'run_invalid';
        end if;
        -- The game's own time, but never more than 10 seconds faster than the server's clock.
        win := greatest(p_ms, elapsed - 10000);
    end if;

    insert into public.leaderboard as l (user_id, country, damage, floors, win_ms)
    values (uid, public.caller_country(p_country), p_damage, p_floors, win)
    on conflict (user_id) do update set
        country = coalesce(excluded.country, l.country),
        damage = l.damage + excluded.damage,
        floors = l.floors + excluded.floors,
        win_ms = least(l.win_ms, excluded.win_ms),     -- least skips nulls
        updated_at = now();
    return true;
end;
$$;

-- One section of the leaderboard ('damage', 'floors' or 'fastest'): the best 50 players, and the
-- caller's own row if they are further down. `value` is milliseconds for 'fastest'.
create or replace function public.get_leaderboard(p_board text)
returns table (place bigint, name text, country text, value bigint, me boolean)
language sql
stable
security definer
set search_path = ''
as $$
    with scores as (
        select l.user_id, l.country, l.updated_at,
            case p_board when 'damage' then l.damage when 'floors' then l.floors when 'fastest' then l.win_ms end as v
        from public.leaderboard l
    ), ranked as (
        select s.*,
            rank() over (order by case when p_board = 'fastest' then s.v else -s.v end) as pl,
            row_number() over (order by case when p_board = 'fastest' then s.v else -s.v end, s.updated_at, s.user_id) as n
        from scores s
        where s.v > 0
    )
    select r.pl, p.display_name, r.country, r.v, r.user_id = auth.uid()
    from ranked r
    join public.profiles p on p.id = r.user_id
    where auth.uid() is not null and (r.n <= 50 or r.user_id = auth.uid())
    order by r.n;
$$;

revoke all on function public.caller_country(text) from public, anon, authenticated;
revoke all on function public.start_run() from public, anon;
revoke all on function public.finish_run(uuid, bigint, int, boolean, bigint, text) from public, anon;
revoke all on function public.get_leaderboard(text) from public, anon;
grant execute on function public.start_run() to authenticated;
grant execute on function public.finish_run(uuid, bigint, int, boolean, bigint, text) to authenticated;
grant execute on function public.get_leaderboard(text) to authenticated;

commit;

-- Shows that it worked: one row, with all three columns true.
select
    to_regclass('public.leaderboard') is not null as table_ready,
    (select relrowsecurity from pg_class where oid = 'public.leaderboard'::regclass) as table_locked,
    (select count(*) = 3 from pg_proc
        where pronamespace = 'public'::regnamespace and proname in ('start_run', 'finish_run', 'get_leaderboard')) as functions_ready;
