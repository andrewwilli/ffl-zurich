-- Run once as the database owner. A collision aborts the migration.
-- Assign the runtime password separately, outside version control.
create role fflz_game login noinherit connection limit 4;
alter role fflz_game set search_path = pg_catalog;
alter role fflz_game set statement_timeout = '5s';
alter role fflz_game set idle_in_transaction_session_timeout = '10s';

create schema fflz;
revoke all on schema fflz from public, anon, authenticated, service_role;
grant usage on schema fflz to fflz_game;

create table fflz.editions (
  id text primary key check (id ~ '^[a-z0-9-]{3,48}$'),
  pack jsonb not null,
  access_hashes jsonb not null,
  state jsonb not null default '{"players":{},"duels":[]}',
  revision integer not null default 0,
  deadline timestamptz not null default now() + interval '5 days'
);
alter table fflz.editions enable row level security;
revoke all on fflz.editions from public, anon, authenticated, service_role;
grant select, update (state,revision) on fflz.editions to fflz_game;

-- The function sets the invite hash for one transaction. No setting means no rows.
create policy read_invited_edition on fflz.editions for select to fflz_game
  using (access_hashes ? (select current_setting('fflz.invite_hash', true)));
create policy save_invited_game on fflz.editions for update to fflz_game
  using (access_hashes ? (select current_setting('fflz.invite_hash', true)))
  with check (access_hashes ? (select current_setting('fflz.invite_hash', true)));
