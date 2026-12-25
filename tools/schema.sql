begin;
create schema if not exists zero_hour;
revoke all on schema zero_hour from public, anon, authenticated;
create table if not exists zero_hour.admin (
  singleton boolean primary key default true check (singleton),
  state jsonb not null
);
create table if not exists zero_hour.analytics (
  kind text not null check (kind in ('game','visit','baseline')),
  id text not null,
  recorded_at timestamptz not null default now(),
  payload jsonb not null,
  primary key (kind,id)
);
create index if not exists analytics_time on zero_hour.analytics(recorded_at);
revoke all on all tables in schema zero_hour from public, anon, authenticated;
alter table zero_hour.admin enable row level security;
alter table zero_hour.analytics enable row level security;
commit;
