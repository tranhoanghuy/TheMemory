-- Kho phim: gộp cuộn, tìm kiếm, sửa nhiều tấm

create extension if not exists unaccent with schema extensions;

-- Cuộn do người dùng tự xếp thì máy không tự gộp vào cuộn khác
alter table public.reels add column by_hand boolean not null default false;

create or replace function public.file_into_reel(m_id uuid) returns uuid language plpgsql security definer set search_path = '' as $$
declare m public.memories; r uuid; near uuid[]; old uuid;
begin
  select * into m from public.memories where id = m_id;
  if m.id is null then return null; end if;
  perform pg_advisory_xact_lock(hashtextextended(m.couple_id::text, 0)); -- nhiều ảnh xong cùng lúc vẫn vào một cuộn

  if m.taken_at is not null then
    delete from public.reel_items x using public.reels q where q.id = x.reel_id and x.memory_id = m.id and q.kind = 'undated';
  end if;
  select reel_id into r from public.reel_items where memory_id = m.id limit 1;
  if r is not null then return r; end if;

  if m.taken_at is null then
    insert into public.reels (couple_id, kind) values (m.couple_id, 'undated') on conflict do nothing;
    select id into r from public.reels where couple_id = m.couple_id and kind = 'undated';
  else
    -- Mọi cuộn có tấm chụp gần tấm này, gần nhất đứng trước
    select array_agg(s.reel_id order by s.gap) into near from (
      select x.reel_id, min(abs(extract(epoch from o.taken_at - m.taken_at))) as gap
      from public.memories o join public.reel_items x on x.memory_id = o.id join public.reels q on q.id = x.reel_id
      where o.couple_id = m.couple_id and q.kind = 'auto' and o.deleted_at is null
        and o.taken_at between m.taken_at - interval '36 hours' and m.taken_at + interval '36 hours'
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

-- Chuyển nhiều tấm sang một cuộn. Không nêu cuộn đích thì mở cuộn mới.
create function public.move_to_reel(ids uuid[], target uuid, new_title text) returns uuid language plpgsql security definer set search_path = '' as $$
declare c uuid := app.couple(); t uuid := target;
begin
  if c is null then raise exception 'no_couple'; end if;
  perform pg_advisory_xact_lock(hashtextextended(c::text, 0));
  if t is null then
    insert into public.reels (couple_id, title, by_hand) values (c, nullif(btrim(new_title), ''), true) returning id into t;
  elsif not exists (select 1 from public.reels where id = t and couple_id = c and kind = 'auto') then return null;
  end if;
  delete from public.reel_items x using public.memories m where m.id = x.memory_id and m.couple_id = c and m.id = any(ids);
  insert into public.reel_items (reel_id, memory_id) select t, m.id from public.memories m where m.couple_id = c and m.id = any(ids) and m.status = 'ready';
  update public.reels q set by_hand = true where q.id = t;
  delete from public.reels q where q.couple_id = c and q.id <> t and not exists (select 1 from public.reel_items x where x.reel_id = q.id);
  return t;
end $$;

-- Tìm không cần dấu: nơi chụp, mô tả, ghi chú, tên cuộn, tên tệp, "tháng 3 2024"
create function public.search_memories(q text, size integer, skip integer) returns table (id uuid, reel_id uuid, total bigint)
language sql stable security invoker set search_path = '' as $$
  with words as (select extensions.unaccent('extensions.unaccent', lower(w)) as w from regexp_split_to_table(btrim(q), '\s+') w where w <> ''),
  hay as (
    select m.id, x.reel_id, m.taken_at, m.created_at, ' ' || extensions.unaccent('extensions.unaccent', lower(concat_ws(' ', m.place, m.alt, r.title, m.file_name,
      'ngày ' || extract(day from m.taken_at) || ' tháng ' || extract(month from m.taken_at) || ' năm ' || extract(year from m.taken_at),
      extract(day from m.taken_at) || '/' || extract(month from m.taken_at) || '/' || extract(year from m.taken_at),
      (select string_agg(n.body, ' ') from public.notes n where n.memory_id = m.id)))) || ' ' as t
    from public.memories m join public.reel_items x on x.memory_id = m.id join public.reels r on r.id = x.reel_id
    where m.status = 'ready' and m.deleted_at is null
  )
  select h.id, h.reel_id, count(*) over () from hay h
  where exists (select 1 from words)
    -- số phải khớp trọn ("tháng 3" không ra tháng 13), chữ thì khớp một phần
    and not exists (select 1 from words where case when w ~ '^\d+$' then h.t !~ ('\D' || w || '\D') else strpos(h.t, w) = 0 end)
  order by h.taken_at desc nulls last, h.created_at desc, h.id limit least(size, 200) offset skip
$$;

revoke all on function public.move_to_reel(uuid[], uuid, text), public.search_memories(text, integer, integer) from public, anon, authenticated;
grant execute on function public.move_to_reel(uuid[], uuid, text), public.search_memories(text, integer, integer) to authenticated;
