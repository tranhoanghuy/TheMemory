-- Chuyến sắp tới, tấm của chuyến, trở lại nơi cũ, hai phía

/* ---------- chuyến sắp tới ---------- */
-- Cuộn của chuyến mang đúng mã của lịch này, và chỉ có khi tấm đầu tiên vào. Cuộn trống bị xóa rồi hoàn tác thì vẫn nối lại được.
create table public.plans (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null default app.couple() references public.couples on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 40),
  starts date not null,
  ends date not null,
  created_at timestamptz not null default now(),
  check (ends >= starts and ends - starts <= 366)
);
create index on public.plans (couple_id, starts);
alter table public.plans enable row level security;
create policy see on public.plans for select to authenticated using (couple_id = (select app.couple()));
create policy write on public.plans for insert to authenticated with check (couple_id = (select app.couple()));
create policy edit on public.plans for update to authenticated using (couple_id = (select app.couple())) with check (couple_id = (select app.couple()));
create policy remove on public.plans for delete to authenticated using (couple_id = (select app.couple()));
revoke all on public.plans from public, anon, authenticated;
grant select, delete, insert (title, starts, ends), update (title, starts, ends) on public.plans to authenticated;
grant all on public.plans to service_role;

-- Như bản trước, thêm hai điều: tấm chụp trong ngày đi thì vào thẳng chuyến đã lên lịch;
-- tấm chụp ngoài ngày đi thì không bao giờ tự vào chuyến đó, không thì ảnh chụp ở nhà mỗi tối sẽ kéo chuyến dài mãi. Về muộn thì sửa ngày về.
create or replace function public.file_into_reel(m_id uuid) returns uuid language plpgsql security definer set search_path = '' as $$
declare m public.memories; r uuid; near uuid[]; old uuid; p public.plans;
begin
  select * into m from public.memories where id = m_id;
  if m.id is null then return null; end if;
  perform pg_advisory_xact_lock(hashtextextended(m.couple_id::text, 0)); -- nhiều ảnh xong cùng lúc vẫn vào một cuộn

  if m.taken_at is not null then
    delete from public.reel_items x using public.reels q where q.id = x.reel_id and x.memory_id = m.id and q.kind = 'undated';
  end if;
  select reel_id into r from public.reel_items where memory_id = m.id limit 1;
  if r is not null then return r; end if;

  -- Hai lịch chồng ngày thì lịch ngắn hơn được chọn
  select * into p from public.plans q where q.couple_id = m.couple_id and m.taken_at::date between q.starts and q.ends order by q.ends - q.starts, q.created_at, q.id limit 1;
  if m.taken_at is null then
    insert into public.reels (couple_id, kind) values (m.couple_id, 'undated') on conflict do nothing;
    select id into r from public.reels where couple_id = m.couple_id and kind = 'undated';
  elsif p.id is not null then
    insert into public.reels (id, couple_id, title, by_hand) values (p.id, m.couple_id, btrim(p.title), true) on conflict do nothing;
    r := p.id;
  else
    -- Mọi cuộn có tấm chụp gần tấm này, gần nhất đứng trước
    select array_agg(s.reel_id order by s.gap) into near from (
      select x.reel_id, min(abs(extract(epoch from o.taken_at - m.taken_at))) as gap
      from public.memories o join public.reel_items x on x.memory_id = o.id join public.reels q on q.id = x.reel_id
      where o.couple_id = m.couple_id and q.kind = 'auto' and o.deleted_at is null
        and o.taken_at between m.taken_at - interval '36 hours' and m.taken_at + interval '36 hours'
        and not exists (select 1 from public.plans l where l.id = q.id)
        and (o.lat is null or m.lat is null or 6371 * 2 * asin(least(1, sqrt(
          sin(radians(o.lat - m.lat) / 2) ^ 2 + cos(radians(o.lat)) * cos(radians(m.lat)) * sin(radians(o.lng - m.lng) / 2) ^ 2))) <= 100)
      group by x.reel_id) s;
    r := near[1];
    if r is null then insert into public.reels (couple_id) values (m.couple_id) returning id into r;
    elsif m.lat is not null then
      -- Ảnh lên không theo thứ tự: tấm này nối hai nửa của cùng một chuyến. Giữ cuộn đã đặt tên hoặc đã ghim.
      select q.id into r from public.reels q where q.id = any(near) order by q.by_hand desc, (q.title is not null) desc, q.pinned desc, array_position(near, q.id) limit 1;
      foreach old in array near loop
        if old <> r and exists (select 1 from public.reels q where q.id = old and q.title is null and not q.pinned and not q.by_hand)
          and not (select q.by_hand from public.reels q where q.id = r)
          -- hai cuộn phải cùng vùng, không chỉ cùng gần tấm này
          and not exists (select 1 from public.reel_items x join public.memories a on a.id = x.memory_id, public.reel_items y join public.memories b on b.id = y.memory_id
            where x.reel_id = r and y.reel_id = old and a.lat is not null and b.lat is not null
              and abs(extract(epoch from a.taken_at - b.taken_at)) < 72 * 3600
              and 6371 * 2 * asin(least(1, sqrt(sin(radians(a.lat - b.lat) / 2) ^ 2 + cos(radians(a.lat)) * cos(radians(b.lat)) * sin(radians(a.lng - b.lng) / 2) ^ 2))) > 100)
        then
          update public.reel_items set reel_id = r where reel_id = old;
          delete from public.reels where id = old;
        end if;
      end loop;
    end if;
  end if;
  insert into public.reel_items (reel_id, memory_id) values (r, m.id) on conflict do nothing;
  return r;
end $$;

/* ---------- tấm của chuyến ---------- */
-- Gắn với tấm ảnh, không gắn với cuộn: gộp cuộn, chuyển đi rồi hoàn tác đều không mất.
-- Không có policy: tấm người kia chọn chỉ đọc được qua hàm bên dưới, khi cả hai đã chọn.
create table public.trip_picks (
  memory_id uuid not null references public.memories on delete cascade,
  author uuid not null references public.members on delete restrict,
  picked_at timestamptz not null default clock_timestamp(),
  primary key (memory_id, author)
);
create index on public.trip_picks (author);
alter table public.trip_picks enable row level security;
revoke all on public.trip_picks from public, anon, authenticated;
grant all on public.trip_picks to service_role;

-- Tấm mỗi người đang chọn trong một chuyến; tấm đã xóa hay đang chờ tráng thì không tính
create function app.picked_in(r uuid) returns table (author uuid, memory_id uuid) language sql stable security definer set search_path = '' as $$
  select distinct on (p.author) p.author, p.memory_id
  from public.trip_picks p join public.reel_items x on x.memory_id = p.memory_id join public.memories m on m.id = p.memory_id
  where x.reel_id = r and m.couple_id = (select app.couple()) and m.status = 'ready' and m.deleted_at is null and not m.waiting
  order by p.author, p.picked_at desc, p.memory_id
$$;
create function public.trip_pick(r uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  -- không trả dòng nào nếu không phải một chuyến (cuộn chưa rõ ngày)
  select jsonb_build_object('mine', a.memory_id, 'done', b.memory_id is not null, 'theirs', case when a.memory_id is not null then b.memory_id end)
  from (select 1 from public.reels q where q.id = r and q.kind = 'auto' and q.couple_id = (select app.couple())) one left join lateral (select v.memory_id from app.picked_in(r) v where v.author = app.me()) a on true
    left join lateral (select v.memory_id from app.picked_in(r) v where v.author <> app.me()) b on true
$$;
-- 'open': hai người đã chọn đủ và đã mở, không đổi nữa. null: tấm không nằm trong chuyến.
-- seen: màn hình đang báo người kia đã chọn hay chưa. Họ vừa chọn mà màn hình chưa biết thì trả 'changed' để hỏi lại, vì chọn xong là khóa.
create function public.pick_for_trip(r uuid, m_id uuid, seen boolean) returns text language plpgsql security definer set search_path = '' as $$
declare c uuid := app.couple();
begin
  if c is null then raise exception 'no_couple'; end if;
  perform pg_advisory_xact_lock(hashtextextended(c::text, 0));
  if not exists (select 1 from public.reel_items x join public.reels q on q.id = x.reel_id join public.memories m on m.id = x.memory_id
    where q.id = r and q.kind = 'auto' and q.couple_id = c and m.id = m_id and m.couple_id = c and m.status = 'ready' and m.deleted_at is null and not m.waiting) then return null; end if;
  if (select count(*) from app.picked_in(r)) = 2 then return 'open'; end if;
  if not seen and exists (select 1 from app.picked_in(r) v where v.author <> app.me()) then return 'changed'; end if;
  delete from public.trip_picks p using public.reel_items x where x.memory_id = p.memory_id and x.reel_id = r and p.author = app.me();
  insert into public.trip_picks (memory_id, author) values (m_id, app.me());
  return 'ok';
end $$;

/* ---------- hai phía ---------- */
-- Hai tấm liền nhau theo giờ chụp, của hai người, cách nhau tối đa 10 phút. Chỉ tin giờ do máy ảnh ghi.
-- Trùng đúng từng giây với tấm của người kia thì coi là một ảnh gửi qua lại, bỏ.
create function public.trip_sides(r uuid) returns table (a uuid, b uuid, at timestamp, gap integer) language sql stable security invoker set search_path = '' as $$
  with shot as (
    select m.id, m.uploaded_by as who, m.taken_at, min(m.uploaded_by::text) over same <> max(m.uploaded_by::text) over same as copied
    from public.reel_items x join public.memories m on m.id = x.memory_id
    where x.reel_id = r and m.status = 'ready' and m.deleted_at is null and m.taken_from = 'exif'
    window same as (partition by m.taken_at)
  ), line as (
    select s.id, s.who, s.taken_at, lag(s.id) over w as before, lag(s.who) over w as before_who, lag(s.taken_at) over w as before_at from shot s where not s.copied window w as (order by s.taken_at, s.id)
  )
  select l.before, l.id, l.before_at, extract(epoch from l.taken_at - l.before_at)::integer from line l
  where l.before_who <> l.who and l.taken_at - l.before_at <= interval '10 minutes' order by 4, 3 limit 500
$$;

/* ---------- trở lại nơi cũ ---------- */
-- Những chuyến cùng nơi với chuyến này, kể cả chính nó; buổi lẻ chưa đặt tên thì không tính: tâm cách nhau tối đa 40 km; thiếu tọa độ thì so nơi chụp hoặc tên.
create function public.same_place(r uuid) returns table (id uuid) language sql stable security invoker set search_path = '' as $$
  with trip as (
    select q.id, extensions.unaccent('extensions.unaccent', lower(btrim(q.title))) as title, extensions.unaccent('extensions.unaccent', lower(btrim(mode() within group (order by m.place)))) as place,
      avg(m.lat) as lat, avg(m.lng) as lng, min(m.taken_at)::date <> max(m.taken_at)::date as long
    from public.reels q join public.reel_items x on x.reel_id = q.id join public.memories m on m.id = x.memory_id
    where q.kind = 'auto' and m.status = 'ready' and m.deleted_at is null and m.taken_at is not null group by q.id
  )
  select t.id from trip t, trip me where me.id = r and (me.title is not null or me.long) and (t.id = r or ((t.title is not null or t.long) and case
    when t.lat is not null and me.lat is not null then 6371 * 2 * asin(least(1, sqrt(sin(radians(t.lat - me.lat) / 2) ^ 2 + cos(radians(t.lat)) * cos(radians(me.lat)) * sin(radians(t.lng - me.lng) / 2) ^ 2))) <= 40
    else coalesce(t.place = me.place, false) or coalesce(t.title = me.title, false) end))
$$;

revoke all on function app.picked_in(uuid) from public, anon, authenticated;
revoke all on function public.trip_pick(uuid), public.pick_for_trip(uuid, uuid, boolean), public.trip_sides(uuid), public.same_place(uuid) from public, anon, authenticated;
grant execute on function public.trip_pick(uuid), public.pick_for_trip(uuid, uuid, boolean), public.trip_sides(uuid), public.same_place(uuid) to authenticated;
