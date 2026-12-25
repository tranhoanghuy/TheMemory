-- Thôi gợi lại, hoặc gợi lại, nhiều tấm hay trọn một cuộn trong một câu. Tấm chờ tráng thì bỏ qua và chỉ báo số.
-- ids trả về chỉ gồm tấm thật sự đổi, để hoàn tác không bật lại tấm vốn đã ẩn từ trước. Không ghi ai đã ẩn.
create function public.set_recall(ids uuid[], wanted boolean) returns jsonb language plpgsql security definer set search_path = '' as $$
declare c uuid := app.couple(); changed jsonb; live integer; held integer;
begin
  if c is null then raise exception 'no_couple'; end if;
  select count(*) into held from public.memories m where m.id = any(ids) and m.couple_id = c and m.waiting and m.deleted_at is null;
  -- Tấm trong thùng rác cũng đổi theo: khôi phục về rồi thì không bất chợt được gợi lại
  with done as (
    update public.memories m set recall = wanted where m.id = any(ids) and m.couple_id = c and m.status = 'ready' and not m.waiting and m.recall <> wanted
    returning m.id, m.deleted_at)
  select coalesce(jsonb_agg(id), '[]'), count(*) filter (where deleted_at is null) into changed, live from done;
  return jsonb_build_object('ids', changed, 'count', live, 'waiting', held);
end $$;

create function public.set_reel_recall(r uuid, wanted boolean) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.reels q where q.id = r and q.couple_id = (select app.couple())) then return null; end if;
  return public.set_recall(array(select x.memory_id from public.reel_items x where x.reel_id = r), wanted);
end $$;
revoke all on function public.set_recall(uuid[], boolean), public.set_reel_recall(uuid, boolean) from public, anon, authenticated;
grant execute on function public.set_recall(uuid[], boolean), public.set_reel_recall(uuid, boolean) to authenticated;
