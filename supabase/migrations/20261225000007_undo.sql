-- Hoàn tác khi sửa nhiều tấm, và sửa ngày hàng loạt

-- Chụp lại cuộn, nơi chụp, ngày của các tấm trước khi sửa. Kèm cả cuộn, vì cuộn hết tấm sẽ bị xóa.
create function public.before_edit(ids uuid[], target uuid default null) returns jsonb language sql stable security definer set search_path = '' as $$
  with mine as (select m.id, x.reel_id, m.place, m.place_from, m.taken_at, m.taken_from from public.memories m left join public.reel_items x on x.memory_id = m.id
    where m.couple_id = app.couple() and m.id = any(ids))
  select jsonb_build_object(
    'items', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'reel', reel_id, 'place', place, 'place_from', place_from, 'taken_at', taken_at, 'taken_from', taken_from)) from mine), '[]'),
    'reels', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'title', r.title, 'pinned', r.pinned, 'by_hand', r.by_hand, 'kind', r.kind)) from public.reels r
      where r.couple_id = app.couple() and (r.id = target or r.id in (select reel_id from mine))), '[]'))
$$;

-- Trả về như trước. Dữ liệu quay về từ trình duyệt nên mọi dòng đều phải thuộc đúng kho của người gọi.
create function public.put_back(was jsonb) returns integer language plpgsql security definer set search_path = '' as $$
declare c uuid := app.couple(); n integer;
begin
  if c is null then raise exception 'no_couple'; end if;
  perform pg_advisory_xact_lock(hashtextextended(c::text, 0));
  insert into public.reels (id, couple_id, kind, title, pinned, by_hand)
    select r.id, c, r.kind, r.title, r.pinned, r.by_hand from jsonb_to_recordset(was->'reels') as r(id uuid, kind text, title text, pinned boolean, by_hand boolean) on conflict do nothing;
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

-- Đổi ngày cho nhiều tấm, giữ giờ chụp của từng tấm. Tấm chưa rõ ngày thì lấy 12 giờ trưa và được xếp vào cuộn.
create function public.set_day(ids uuid[], new_day date) returns integer language plpgsql security definer set search_path = '' as $$
declare c uuid := app.couple(); n integer;
begin
  if c is null then raise exception 'no_couple'; end if;
  update public.memories m set taken_at = new_day + coalesce(m.taken_at::time, time '12:00'), taken_from = 'user' where m.couple_id = c and m.id = any(ids) and m.status = 'ready';
  get diagnostics n = row_count;
  perform public.file_into_reel(x.memory_id) from public.reel_items x join public.reels q on q.id = x.reel_id where q.couple_id = c and q.kind = 'undated' and x.memory_id = any(ids);
  delete from public.reels q where q.couple_id = c and q.kind = 'undated' and not exists (select 1 from public.reel_items x where x.reel_id = q.id);
  return n;
end $$;

revoke all on function public.before_edit(uuid[], uuid), public.put_back(jsonb), public.set_day(uuid[], date) from public, anon, authenticated;
grant execute on function public.before_edit(uuid[], uuid), public.put_back(jsonb), public.set_day(uuid[], date) to authenticated;
