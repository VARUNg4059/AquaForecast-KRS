begin;
create table if not exists public.planning_entries (
 kind text not null check(kind in ('history','forecast','report')),
 mode text not null check(mode in ('demo','planning')),
 id text not null,
 payload jsonb not null check(jsonb_typeof(payload)='object'),
 created_at timestamptz not null default now(),
 primary key(kind, mode, id)
);
alter table public.planning_entries enable row level security;
revoke all on public.planning_entries from anon, authenticated;
grant select, insert, update, delete on public.planning_entries to service_role;
commit;