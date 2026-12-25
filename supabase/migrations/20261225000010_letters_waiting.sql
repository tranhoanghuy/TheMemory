-- Số thư đã tới ngày mà chính mình chưa mở. Không đếm, không nhắc gì tới thư chưa tới ngày.
create function public.letters_waiting() returns integer language sql stable security definer set search_path = '' as $$
  select count(*)::integer from public.letters l
  where l.couple_id = (select app.couple()) and l.sealed_at is not null and l.opens_on <= (now() at time zone 'Asia/Ho_Chi_Minh')::date
    and not exists (select 1 from public.letter_views v where v.letter_id = l.id and v.user_id = (select auth.uid()))
$$;
revoke all on function public.letters_waiting() from public, anon, authenticated;
grant execute on function public.letters_waiting() to authenticated;
