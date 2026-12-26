-- Sửa hàng loạt phải bỏ qua tấm đang chờ tráng, như set_place và set_recall đã làm: các hàm này không đi qua RLS.
-- before_edit còn trả ngày và nơi chụp về trình duyệt, nên thiếu điều kiện này là lộ tấm chưa mở.
create or replace function public.before_edit(ids uuid[], target uuid default null) returns jsonb language sql stable security definer set search_path = '' as $$
  with mine as (select m.id, x.reel_id, m.place, m.place_from, m.taken_at, m.taken_from from public.memories m left join public.reel_items x on x.memory_id = m.id
    where m.couple_id = app.couple() and m.id = any(ids) and not m.waiting)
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
    from jsonb_to_recordset(was->'items') as v(id uuid, reel uuid, place text, place_from text, taken_at timestamp, taken_from text) join public.memories m on m.id = v.id and m.couple_id = c and not m.waiting;
  update public.memories m set place = b.place, place_from = b.place_from, taken_at = b.taken_at, taken_from = b.taken_from from pg_temp.back b where m.id = b.id;
  get diagnostics n = row_count;
  delete from public.reel_items x using pg_temp.back b where x.memory_id = b.id and b.reel is not null;
  insert into public.reel_items (reel_id, memory_id) select b.reel, b.id from pg_temp.back b where b.reel is not null;
  delete from public.reels q where q.couple_id = c and not exists (select 1 from public.reel_items x where x.reel_id = q.id);
  drop table pg_temp.back;
  return n;
end $$;
create or replace function public.set_day(ids uuid[], new_day date) returns integer language plpgsql security definer set search_path = '' as $$
declare c uuid := app.couple(); n integer;
begin
  if c is null then raise exception 'no_couple'; end if;
  update public.memories m set taken_at = new_day + coalesce(m.taken_at::time, time '12:00'), taken_from = 'user' where m.couple_id = c and m.id = any(ids) and m.status = 'ready' and not m.waiting;
  get diagnostics n = row_count;
  perform public.file_into_reel(x.memory_id) from public.reel_items x join public.reels q on q.id = x.reel_id join public.memories m on m.id = x.memory_id where q.couple_id = c and q.kind = 'undated' and x.memory_id = any(ids) and not m.waiting;
  delete from public.reels q where q.couple_id = c and q.kind = 'undated' and not exists (select 1 from public.reel_items x where x.reel_id = q.id);
  return n;
end $$;
create or replace function public.move_to_reel(ids uuid[], target uuid, new_title text) returns uuid language plpgsql security definer set search_path = '' as $$
declare c uuid := app.couple(); t uuid := target; n integer;
begin
  if c is null then raise exception 'no_couple'; end if;
  perform pg_advisory_xact_lock(hashtextextended(c::text, 0));
  if t is null then
    insert into public.reels (couple_id, title, by_hand) values (c, nullif(btrim(new_title), ''), true) returning id into t;
  elsif not exists (select 1 from public.reels where id = t and couple_id = c and kind = 'auto') then return null;
  end if;
  delete from public.reel_items x using public.memories m where m.id = x.memory_id and m.couple_id = c and m.id = any(ids) and m.status = 'ready' and not m.waiting;
  insert into public.reel_items (reel_id, memory_id) select t, m.id from public.memories m where m.couple_id = c and m.id = any(ids) and m.status = 'ready' and not m.waiting;
  get diagnostics n = row_count;
  if n = 0 then -- không có tấm nào để chuyển: bỏ cuộn vừa mở, không đụng cuộn đích
    if target is null then delete from public.reels q where q.id = t; end if;
    return null;
  end if;
  update public.reels q set by_hand = true where q.id = t;
  delete from public.reels q where q.couple_id = c and q.id <> t and not exists (select 1 from public.reel_items x where x.reel_id = q.id);
  return t;
end $$;
