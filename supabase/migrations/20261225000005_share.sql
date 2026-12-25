-- Link chia sẻ: chụp lại đúng những tấm đã chọn, có hạn, thu hồi được. Tấm thêm sau không tự lọt vào.
create table public.shares (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples on delete cascade,
  created_by uuid not null references public.members on delete cascade,
  token_hash text not null unique, -- chỉ lưu mã băm
  title text not null check (char_length(title) between 1 and 80),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index on public.shares (couple_id);
create table public.share_items (
  share_id uuid not null references public.shares on delete cascade,
  memory_id uuid not null references public.memories on delete cascade,
  primary key (share_id, memory_id)
);
create index on public.share_items (memory_id);

alter table public.shares enable row level security;
alter table public.share_items enable row level security;
create policy see on public.shares for select to authenticated using (couple_id = (select app.couple()));
create policy remove on public.shares for delete to authenticated using (couple_id = (select app.couple()));
create policy see on public.share_items for select to authenticated using (exists (select 1 from public.shares s where s.id = share_id));
revoke all on public.shares, public.share_items from anon, authenticated;
grant select (id, couple_id, created_by, title, created_at, expires_at), delete on public.shares to authenticated;
grant select on public.share_items to authenticated;
grant all on public.shares, public.share_items to service_role;

create function public.create_share(ids uuid[], name text, days integer) returns text language plpgsql security definer set search_path = '' as $$
declare c uuid := app.couple(); s uuid; n integer; t text := encode(extensions.gen_random_bytes(24), 'hex');
begin
  if c is null then raise exception 'no_couple'; end if;
  insert into public.shares (couple_id, created_by, token_hash, title, expires_at)
    values (c, auth.uid(), encode(extensions.digest(t, 'sha256'), 'hex'), btrim(name), now() + make_interval(days => least(greatest(days, 1), 90))) returning id into s;
  insert into public.share_items select s, m.id from public.memories m where m.id = any(ids) and m.couple_id = c and m.status = 'ready' and m.deleted_at is null;
  get diagnostics n = row_count;
  if n = 0 then raise exception 'empty_share'; end if;
  return t;
end $$;
revoke all on function public.create_share(uuid[], text, integer) from public, anon;
grant execute on function public.create_share(uuid[], text, integer) to authenticated;

-- Dung lượng bản gốc theo năm, theo loại
create function public.archive_usage() returns table (year integer, kind text, trashed boolean, total bigint, bytes bigint)
language sql stable security invoker set search_path = '' as $$
  select extract(year from m.taken_at)::integer, m.kind, m.deleted_at is not null, count(*), sum(m.bytes)::bigint
  from public.memories m where m.status = 'ready' group by 1, 2, 3
$$;
revoke all on function public.archive_usage() from public, anon;
grant execute on function public.archive_usage() to authenticated;
