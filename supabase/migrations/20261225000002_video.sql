-- Video là một đoạn phim nằm lẫn với ảnh của cùng chuyến đi
alter table public.memories add column kind text not null default 'photo' check (kind in ('photo', 'video')), add column seconds real;

drop function public.reel_list();
create function public.reel_list() returns table (id uuid, kind text, title text, pinned boolean, total bigint, videos bigint, first timestamp, last timestamp, place text, cover uuid)
language sql stable security invoker set search_path = '' as $$
  select r.id, r.kind, r.title, r.pinned, count(*), count(*) filter (where m.kind = 'video'), min(m.taken_at), max(m.taken_at),
    mode() within group (order by m.place), (array_agg(m.id order by m.kind = 'video', m.taken_at nulls last, m.created_at))[1]
  from public.reels r join public.reel_items x on x.reel_id = r.id join public.memories m on m.id = x.memory_id
  where m.status = 'ready' and m.deleted_at is null
  group by r.id
  order by max(m.taken_at) desc nulls last, r.created_at desc
$$;
revoke all on function public.reel_list() from public, anon, authenticated;
grant execute on function public.reel_list() to authenticated;

-- Tấm có ghi chú và video được bày trước
create or replace function public.reel_picks(r_id uuid, size integer) returns table (id uuid)
language sql stable security invoker set search_path = '' as $$
  with a as (
    select m.id, m.taken_at, m.created_at, m.kind = 'video' or exists (select 1 from public.notes n where n.memory_id = m.id) as told,
      coalesce(m.taken_at - lag(m.taken_at) over w > interval '10 seconds' or m.kind = 'video' or lag(m.kind) over w = 'video', true) as fresh
    from public.reel_items x join public.memories m on m.id = x.memory_id
    where x.reel_id = r_id and m.status = 'ready' and m.deleted_at is null
    window w as (order by m.taken_at nulls last, m.created_at, m.id)
  ), b as (select a.*, sum(fresh::int) over (order by taken_at nulls last, created_at, id) as burst from a),
  c as (select distinct on (burst) * from b order by burst, told desc, taken_at, id),
  t as (select c.id from c where told order by burst limit size),
  d as (select c.id, row_number() over (order by burst) - 1 as i, count(*) over () as n from c where c.id not in (select t.id from t)),
  k as (select greatest(size - (select count(*) from t), 0) as want)
  select t.id from t
  union all
  select d.id from d, k where k.want > 0 and (d.n <= k.want or d.i * k.want / d.n <> (d.i - 1) * k.want / d.n or d.i = 0)
  limit size
$$;
