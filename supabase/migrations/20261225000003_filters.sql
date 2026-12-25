-- Yêu thích, và lọc kết hợp với tìm chữ
alter table public.memories add column favorite boolean not null default false;
grant update (favorite) on public.memories to authenticated;
drop function public.search_memories(text, integer, integer);

-- Gõ "video" để chỉ tìm video
-- Chữ thường không dấu; "tháng 8" dính thành "thang8" để không khớp nhầm ngày 8
create function public.plain(s text) returns text language sql stable set search_path = '' as $$
  select regexp_replace(extensions.unaccent('extensions.unaccent', lower(s)), '\m(ngay|thang|nam) +(\d+)', '\1\2', 'g')
$$;

create function public.find_memories(q text, y integer, k text, who uuid, fav boolean, bare boolean, size integer, skip integer) returns table (id uuid, reel_id uuid, total bigint)
language sql stable security invoker set search_path = '' as $$
  with words as (select w from regexp_split_to_table(public.plain(q), '\s+') w where w <> ''),
  hay as (
    select m.id, x.reel_id, m.taken_at, m.created_at, ' ' || public.plain(concat_ws(' ', case when m.kind = 'video' then 'video' end, m.place, m.alt, r.title, m.file_name,
      'ngày ' || extract(day from m.taken_at) || ' tháng ' || extract(month from m.taken_at) || ' năm ' || extract(year from m.taken_at),
      extract(day from m.taken_at) || '/' || extract(month from m.taken_at) || '/' || extract(year from m.taken_at),
      (select string_agg(n.body, ' ') from public.notes n where n.memory_id = m.id))) || ' ' as t
    from public.memories m join public.reel_items x on x.memory_id = m.id join public.reels r on r.id = x.reel_id
    where m.status = 'ready' and m.deleted_at is null
      and (y is null or extract(year from m.taken_at) = y) and (k is null or m.kind = k) and (who is null or m.uploaded_by = who)
      and (not fav or m.favorite) and (not bare or not exists (select 1 from public.notes n where n.memory_id = m.id))
  )
  select h.id, h.reel_id, count(*) over () from hay h
  -- số phải khớp trọn ("tháng 3" không ra tháng 13), chữ thì khớp một phần
  where not exists (select 1 from words where case when w ~ '^[a-z]*\d+$' then h.t !~ (case when w ~ '^\d' then '\D' else '' end || w || '\D') else strpos(h.t, w) = 0 end)
  order by h.taken_at desc nulls last, h.created_at desc, h.id limit least(size, 200) offset skip
$$;

revoke all on function public.plain(text) from public, anon, authenticated;
grant execute on function public.plain(text) to authenticated;
revoke all on function public.find_memories(text, integer, text, uuid, boolean, boolean, integer, integer) from public, anon, authenticated;
grant execute on function public.find_memories(text, integer, text, uuid, boolean, boolean, integer, integer) to authenticated;
