-- Chuyến đi: ảnh bìa tự chọn, bình luận qua lại và dấu bút sáp trên từng tấm

alter table public.reels add column cover uuid references public.memories on delete set null;
create index on public.reels (cover) where cover is not null;
grant update (cover) on public.reels to authenticated;

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  memory_id uuid not null references public.memories on delete cascade,
  author uuid not null references public.members on delete restrict,
  body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index on public.comments (memory_id, created_at);
create index on public.comments (author, created_at);

-- Mỗi người một dấu trên mỗi tấm
create table public.marks (
  memory_id uuid not null references public.memories on delete cascade,
  author uuid not null references public.members on delete restrict,
  mark text not null check (mark in ('love', 'star', 'laugh', 'wow')),
  updated_at timestamptz not null default now(),
  primary key (memory_id, author)
);
create index on public.marks (author, updated_at);

-- Cùng hàng rào với ghi chú: đúng kho, và tấm đang chờ tráng thì chưa ai thấy gì. Tấm trong thùng rác chỉ đọc.
alter table public.comments enable row level security;
alter table public.marks enable row level security;
create policy see on public.comments for select to authenticated
  using (exists (select 1 from public.memories m where m.id = memory_id and m.couple_id = (select app.couple()) and not m.waiting));
create policy write on public.comments for insert to authenticated
  with check (author = auth.uid() and exists (select 1 from public.memories m where m.id = memory_id and m.couple_id = (select app.couple()) and not m.waiting and m.status = 'ready' and m.deleted_at is null));
create policy remove on public.comments for delete to authenticated using (author = auth.uid());
create policy see on public.marks for select to authenticated
  using (exists (select 1 from public.memories m where m.id = memory_id and m.couple_id = (select app.couple()) and not m.waiting));
create policy write on public.marks for insert to authenticated
  with check (author = auth.uid() and exists (select 1 from public.memories m where m.id = memory_id and m.couple_id = (select app.couple()) and not m.waiting and m.status = 'ready' and m.deleted_at is null));
create policy edit on public.marks for update to authenticated using (author = auth.uid())
  with check (author = auth.uid() and exists (select 1 from public.memories m where m.id = memory_id and m.couple_id = (select app.couple()) and not m.waiting and m.status = 'ready' and m.deleted_at is null));
create policy remove on public.marks for delete to authenticated using (author = auth.uid());

revoke all on public.comments, public.marks from public, anon, authenticated;
grant select, delete, insert (memory_id, author, body) on public.comments to authenticated;
grant select, delete, insert (memory_id, author, mark), update (mark, updated_at) on public.marks to authenticated;
grant all on public.comments, public.marks to service_role;

-- Bìa đã chọn đứng trước, miễn là tấm đó còn trong cuộn và còn xem được
create or replace function public.reel_list() returns table (id uuid, kind text, title text, pinned boolean, total bigint, videos bigint, first timestamp, last timestamp, place text, cover uuid)
language sql stable security invoker set search_path = '' as $$
  select r.id, r.kind, r.title, r.pinned, count(*), count(*) filter (where m.kind = 'video'), min(m.taken_at), max(m.taken_at),
    mode() within group (order by m.place), (array_agg(m.id order by m.id is not distinct from r.cover desc, m.kind = 'video', m.taken_at nulls last, m.created_at))[1]
  from public.reels r join public.reel_items x on x.reel_id = r.id join public.memories m on m.id = x.memory_id
  where m.status = 'ready' and m.deleted_at is null
  group by r.id
  order by max(m.taken_at) desc nulls last, r.created_at desc
$$;

-- Hoàn tác phải trả lại cả ảnh bìa, vì cuộn hết tấm đã bị xóa cùng bìa của nó
create or replace function public.before_edit(ids uuid[], target uuid default null) returns jsonb language sql stable security definer set search_path = '' as $$
  with mine as (select m.id, x.reel_id, m.place, m.place_from, m.taken_at, m.taken_from from public.memories m left join public.reel_items x on x.memory_id = m.id
    where m.couple_id = app.couple() and m.id = any(ids))
  select jsonb_build_object(
    'items', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'reel', reel_id, 'place', place, 'place_from', place_from, 'taken_at', taken_at, 'taken_from', taken_from)) from mine), '[]'),
    'reels', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'title', r.title, 'pinned', r.pinned, 'by_hand', r.by_hand, 'kind', r.kind, 'cover', r.cover)) from public.reels r
      where r.couple_id = app.couple() and (r.id = target or r.id in (select reel_id from mine))), '[]'))
$$;
create or replace function public.put_back(was jsonb) returns integer language plpgsql security definer set search_path = '' as $$
declare c uuid := app.couple(); n integer;
begin
  if c is null then raise exception 'no_couple'; end if;
  perform pg_advisory_xact_lock(hashtextextended(c::text, 0));
  insert into public.reels (id, couple_id, kind, title, pinned, by_hand, cover)
    select r.id, c, r.kind, r.title, r.pinned, r.by_hand, (select m.id from public.memories m where m.id = r.cover and m.couple_id = c)
    from jsonb_to_recordset(was->'reels') as r(id uuid, kind text, title text, pinned boolean, by_hand boolean, cover uuid) on conflict do nothing;
  update public.reels q set by_hand = r.by_hand from jsonb_to_recordset(was->'reels') as r(id uuid, by_hand boolean) where q.id = r.id and q.couple_id = c;

  create temp table back on commit drop as
    select m.id, v.place, v.place_from, v.taken_at, v.taken_from,
      coalesce((select q.id from public.reels q where q.id = v.reel and q.couple_id = c), (select q.id from public.reels q where q.couple_id = c and q.kind = 'undated' and v.taken_at is null)) as reel
    from jsonb_to_recordset(was->'items') as v(id uuid, reel uuid, place text, place_from text, taken_at timestamp, taken_from text) join public.memories m on m.id = v.id and m.couple_id = c;
  update public.memories m set place = b.place, place_from = b.place_from, taken_at = b.taken_at, taken_from = b.taken_from from pg_temp.back b where m.id = b.id;
  get diagnostics n = row_count;
  delete from public.reel_items x using pg_temp.back b where x.memory_id = b.id and b.reel is not null;
  insert into public.reel_items (reel_id, memory_id) select b.reel, b.id from pg_temp.back b where b.reel is not null;
  delete from public.reels q where q.couple_id = c and not exists (select 1 from public.reel_items x where x.reel_id = q.id);
  drop table pg_temp.back;
  return n;
end $$;
