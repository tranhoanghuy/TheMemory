-- Sửa nơi chụp cho nhiều tấm trong một giao dịch: đổi hết, hoặc không đổi gì. Danh sách mã nằm trong thân yêu cầu nên không phải chia nhỏ.
create function public.set_place(ids uuid[], new_place text) returns integer language plpgsql security definer set search_path = '' as $$
declare c uuid := app.couple(); n integer;
begin
  if c is null then raise exception 'no_couple'; end if;
  update public.memories m set place = nullif(new_place, ''), place_from = case when new_place <> '' then 'user' end where m.couple_id = c and m.id = any(ids) and m.status = 'ready' and not m.waiting; -- hàm này không đi qua RLS nên tự bỏ tấm chờ tráng
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.set_place(uuid[], text) from public, anon, authenticated;
grant execute on function public.set_place(uuid[], text) to authenticated;
