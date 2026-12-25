-- Tìm nhanh khi kho lớn: phần chữ cố định của mỗi tấm được bỏ dấu sẵn lúc ghi, không phải làm lại mỗi lần tìm
create function app.plain_fixed(s text) returns text language sql immutable set search_path = '' as $$
  select regexp_replace(extensions.unaccent('extensions.unaccent'::regdictionary, lower(s)), '\m(ngay|thang|nam) +(\d+)', '\1\2', 'g')
$$;
alter table public.memories add column find_text text generated always as (' ' || app.plain_fixed(
  case when kind = 'video' then 'video ' else '' end || coalesce(place, '') || ' ' || coalesce(alt, '') || ' ' || file_name || ' ' || coalesce(
    'ngày ' || extract(day from taken_at)::integer || ' tháng ' || extract(month from taken_at)::integer || ' năm ' || extract(year from taken_at)::integer || ' '
    || extract(day from taken_at)::integer || '/' || extract(month from taken_at)::integer || '/' || extract(year from taken_at)::integer, '')) || ' ') stored;

create or replace function public.find_memories(q text, y integer, k text, who uuid, fav boolean, bare boolean, size integer, skip integer) returns table (id uuid, reel_id uuid, total bigint)
language sql stable security invoker set search_path = ''
-- Database tưởng nhầm hai bảng tạm bên dưới chỉ có vài dòng rồi so từng cặp, chậm gấp nhiều lần khi kho lớn
set enable_nestloop = off as $$
  with words as (select w from regexp_split_to_table(public.plain(q), '\s+') w where w <> ''),
  rolls as materialized (select r.id, coalesce(public.plain(r.title), '') || ' ' as t from public.reels r),
  said as materialized (select n.memory_id, public.plain(string_agg(n.body, ' ')) || ' ' as t from public.notes n group by n.memory_id),
  hay as (
    select m.id, x.reel_id, m.taken_at, m.created_at, m.find_text || r.t || coalesce(n.t, '') as t
    from public.memories m join public.reel_items x on x.memory_id = m.id join rolls r on r.id = x.reel_id left join said n on n.memory_id = m.id
    where m.status = 'ready' and m.deleted_at is null
      and (y is null or extract(year from m.taken_at) = y) and (k is null or m.kind = k) and (who is null or m.uploaded_by = who)
      and (not fav or m.favorite) and (not bare or n.memory_id is null)
  )
  select h.id, h.reel_id, count(*) over () from hay h
  -- số phải khớp trọn ("tháng 3" không ra tháng 13), chữ thì khớp một phần
  where not exists (select 1 from words where case when w ~ '^[a-z]*\d+$' then h.t !~ (case when w ~ '^\d' then '\D' else '' end || w || '\D') else strpos(h.t, w) = 0 end)
  order by h.taken_at desc nulls last, h.created_at desc, h.id limit least(size, 200) offset skip
$$;

-- Ngày này năm xưa: mỗi ngày một tấm; tấm đã ẩn thì không bao giờ gợi lại
alter table public.memories add column recall boolean not null default true;
grant update (recall) on public.memories to authenticated;
create function public.recall_of(today date) returns table (id uuid, reel_id uuid)
language sql stable security invoker set search_path = '' as $$
  select m.id, x.reel_id from public.memories m join public.reel_items x on x.memory_id = m.id
  where m.status = 'ready' and m.deleted_at is null and m.recall and m.taken_at < today::timestamp - interval '300 days' and to_char(m.taken_at, 'MMDD') = to_char(today, 'MMDD')
  order by exists (select 1 from public.notes n where n.memory_id = m.id) desc, m.favorite desc, md5(m.id::text || today::text) limit 1
$$;
revoke all on function public.recall_of(date) from public, anon;
grant execute on function public.recall_of(date) to authenticated;
create or replace function public.suggest_reel(today date) returns table (id uuid, reason text)
language sql stable security invoker set search_path = '' as $$
  select q.id, q.reason from (
    (select l.id, 'pinned' as reason, 1 as o from public.reel_list() l where l.pinned limit 1)
    union all
    (select c.reel_id, 'this_day', 2 from public.recall_of(today) c)
    union all
    (select l.id, 'latest', 3 from public.reel_list() l limit 1)
  ) q order by q.o limit 1
$$;
