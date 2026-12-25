-- Token đăng nhập được kiểm tại chỗ nên bình thường vẫn dùng được tới một giờ sau khi phiên đã bị cắt.
-- Từ đây database chỉ nhận người có phiên còn sống, để đổi mật khẩu hay đăng xuất mọi thiết bị có tác dụng ngay.
create function app.me() returns uuid language sql stable security definer set search_path = '' as $$
  select s.user_id from auth.sessions s where s.id = (auth.jwt() ->> 'session_id')::uuid and s.user_id = auth.uid()
$$;
revoke all on function app.me() from public, anon;
grant execute on function app.me() to authenticated;

create or replace function app.couple() returns uuid language sql stable security definer set search_path = '' as $$
  select couple_id from public.members where user_id = app.me()
$$;

alter policy edit on public.notes using (author = (select app.me())) with check (author = (select app.me()));
alter policy remove on public.notes using (author = (select app.me()));
alter policy own on public.letter_drafts using (author = (select app.me())) with check (author = (select app.me()));

-- Hai hàm này chạy khi chưa có kho nên không đi qua app.couple()
create or replace function public.create_couple(my_name text) returns void language plpgsql security definer set search_path = '' as $$
declare c uuid; me uuid := app.me();
begin
  if me is null then raise exception 'no_session'; end if;
  if exists (select 1 from public.members where user_id = me) then return; end if;
  insert into public.couples default values returning id into c;
  insert into public.members (user_id, couple_id, slot, name) values (me, c, 0, btrim(my_name));
end $$;

create or replace function public.accept_invite(token text, my_name text) returns void language plpgsql security definer set search_path = '' as $$
declare i public.invites; me uuid := app.me();
begin
  if me is null then raise exception 'no_session'; end if;
  select * into i from public.invites
    where token_hash = encode(extensions.digest(token, 'sha256'), 'hex') for update;
  if i.id is null or i.used_at is not null or i.expires_at <= now() then raise exception 'bad_invite'; end if;
  if exists (select 1 from public.members where user_id = me) then raise exception 'already_member'; end if;
  insert into public.members (user_id, couple_id, slot, name) values (me, i.couple_id, 1, btrim(my_name));
  update public.invites set used_at = now() where id = i.id;
exception when unique_violation then raise exception 'full';
end $$;
