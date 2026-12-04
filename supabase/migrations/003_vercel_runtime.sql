begin;
-- Runtime tables use the existing API payloads and independent dataset modes.
create table public.aqua_runtime_rows (
  seq bigint generated always as identity primary key,
  mode text not null check (mode in ('demo','planning','prototype')),
  bucket text not null check (bucket in ('readings','calibrations','sessions','ledger','audit')),
  id text not null, payload jsonb not null,
  unique (mode,bucket,id)
);
create index aqua_runtime_history on public.aqua_runtime_rows(mode,bucket,seq desc);
create unique index aqua_runtime_open_session on public.aqua_runtime_rows(mode)
where bucket='sessions' and payload->>'status'='open';

create table public.aqua_source_cache(id text primary key, payload jsonb not null);
create table public.aqua_ingestion_log(id bigint generated always as identity primary key,source text not null, attempted_at timestamptz not null,status text not null,error text);
alter table public.aqua_runtime_rows enable row level security;
alter table public.aqua_source_cache enable row level security;
alter table public.aqua_ingestion_log enable row level security;
revoke all on public.aqua_runtime_rows,public.aqua_source_cache,public.aqua_ingestion_log from public,anon,authenticated;
grant select,insert,update on public.aqua_runtime_rows,public.aqua_source_cache,public.aqua_ingestion_log to service_role;
grant usage on sequence public.aqua_runtime_rows_seq_seq,public.aqua_ingestion_log_id_seq to service_role;

create function public.aqua_write_source(source_id text, entry jsonb) returns void
language plpgsql set search_path = pg_catalog,public as $$
begin
  insert into public.aqua_source_cache values(source_id,entry)
    on conflict(id) do update set payload=excluded.payload
    where (excluded.payload->>'lastAttempt')::timestamptz >= (aqua_source_cache.payload->>'lastAttempt')::timestamptz
      and (excluded.payload->>'lastSuccess' is not null or aqua_source_cache.payload->>'lastSuccess' is null)
      and coalesce(excluded.payload->>'lastSuccess','') >= coalesce(aqua_source_cache.payload->>'lastSuccess','');
  insert into public.aqua_ingestion_log(source,attempted_at,status,error)
  values(source_id,(entry->>'lastAttempt')::timestamptz,entry->>'status',entry->>'error');
end $$;
revoke all on function public.aqua_write_source(text,jsonb) from public,anon,authenticated;
grant execute on function public.aqua_write_source(text,jsonb) to service_role;
create table public.aqua_runtime_versions(mode text primary key, version bigint not null default 0);
alter table public.aqua_runtime_versions enable row level security;
revoke all on public.aqua_runtime_versions from public,anon,authenticated;
grant select,insert,update on public.aqua_runtime_versions to service_role;

-- Only load the records the existing device operation can inspect. Each response
-- uses one statement snapshot, including the version used for optimistic writes.
create function public.aqua_device_snapshot(dataset text, operation text, input jsonb, history_limit integer)
returns jsonb language sql stable set search_path = pg_catalog,public as $$
  with target_session as (
    select payload from public.aqua_runtime_rows where mode=dataset and bucket='sessions' and id=input->>'sessionId'
  ), selected as (
    select seq,bucket,id,payload from public.aqua_runtime_rows where mode=dataset and (
      bucket='calibrations'
      or (bucket='sessions' and (payload->>'status'='open' or id=input->>'sessionId'))
      or (bucket='readings' and (id=input->>'readingId' or
        (operation='iot/session/complete' and seq>(select (payload#>>'{start,seq}')::bigint from target_session))))
      or (bucket='ledger' and (operation='allocation/ledger' or id=input->>'eventId' or id='session:'||(input->>'sessionId')))
    )
    union
    (select seq,bucket,id,payload from public.aqua_runtime_rows where mode=dataset and bucket='readings'
      order by seq desc limit greatest(3,least(500,history_limit)))
    union
    (select seq,bucket,id,payload from public.aqua_runtime_rows where mode=dataset and bucket='ledger' order by seq desc limit 1)
  )
  select jsonb_build_object('version',coalesce((select version from public.aqua_runtime_versions where mode=dataset),0),
    'rows',coalesce((select jsonb_agg(to_jsonb(s) order by seq) from selected s),'[]'::jsonb))
$$;

-- The mode revision serializes concurrent edits across independent functions.
-- Session completion and its allocation entry commit or roll back together.
create function public.aqua_device_commit(dataset text, expected bigint, changes jsonb)
returns boolean language plpgsql set search_path = pg_catalog,public as $$
declare item jsonb;
begin
  insert into public.aqua_runtime_versions(mode) values(dataset) on conflict do nothing;
  update public.aqua_runtime_versions set version=version+1 where mode=dataset and version=expected;
  if not found then return false; end if;
  for item in select value from jsonb_array_elements(changes) loop
    insert into public.aqua_runtime_rows(mode,bucket,id,payload)
    values(dataset,item->>'bucket',item->>'id',item->'payload')
    on conflict(mode,bucket,id) do update set payload=excluded.payload;
  end loop;
  return true;
end $$;
revoke all on function public.aqua_device_snapshot(text,text,jsonb,integer),public.aqua_device_commit(text,bigint,jsonb) from public,anon,authenticated;
grant execute on function public.aqua_device_snapshot(text,text,jsonb,integer),public.aqua_device_commit(text,bigint,jsonb) to service_role;
commit;
