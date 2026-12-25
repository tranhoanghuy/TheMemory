-- app.couple() từng chạy lại cho từng tấm ảnh, kho 20.000 tấm thì quá giờ. (select ...) để chỉ chạy một lần cho cả câu.
create or replace function public.archive_usage() returns table (year integer, kind text, trashed boolean, total bigint, bytes bigint)
language sql stable security definer set search_path = '' as $$
  select extract(year from m.taken_at)::integer, m.kind, m.deleted_at is not null, count(*), sum(m.bytes)::bigint
  from public.memories m where m.status = 'ready' and m.couple_id = (select app.couple()) group by 1, 2, 3
$$;
