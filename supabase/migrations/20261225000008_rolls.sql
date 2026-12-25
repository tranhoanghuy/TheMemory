-- Cuộn phim chờ tráng: vừa thêm xong thì cất tới 8 giờ sáng hôm sau, hai người cùng mở.
-- Tệp đã nằm trong kho ngay từ đầu; "chờ" chỉ là không cho đọc.
create table public.rolls (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples on delete cascade,
  author uuid not null references auth.users on delete cascade,
  opens_at timestamptz not null,
  opened_at timestamptz, opened_by uuid references auth.users on delete set null,
  created_at timestamptz not null default now()
);
create index on public.rolls (couple_id, opens_at);
-- Ai đã tự tay mở cuộn nào: người mở sau vẫn có lần mở của mình
create table public.roll_views (roll_id uuid not null references public.rolls on delete cascade, user_id uuid not null references auth.users on delete cascade, primary key (roll_id, user_id));
alter table public.rolls enable row level security; alter table public.roll_views enable row level security; -- không có policy: chỉ đi qua hàm bên dưới
revoke all on public.rolls, public.roll_views from anon, authenticated;
grant all on public.rolls, public.roll_views to service_role;

alter table public.memories add column roll_id uuid references public.rolls on delete set null, add column waiting boolean not null default false;
create index on public.memories (roll_id) where roll_id is not null;

-- Chặn ở đây thì kho phim, tìm kiếm, gợi nhớ, ghi chú và tải ảnh gốc đều không thấy
drop policy see on public.memories; drop policy edit on public.memories; drop policy see on public.notes; drop policy write on public.notes;
create policy see on public.memories for select to authenticated using (couple_id = (select app.couple()) and not waiting);
create policy edit on public.memories for update to authenticated using (couple_id = (select app.couple()) and not waiting) with check (couple_id = (select app.couple()));
create policy see on public.notes for select to authenticated
  using (exists (select 1 from public.memories m where m.id = memory_id and m.couple_id = (select app.couple()) and not m.waiting));
create policy write on public.notes for insert to authenticated
  with check (author = auth.uid() and exists (select 1 from public.memories m where m.id = memory_id and m.couple_id = (select app.couple()) and not m.waiting));

create function public.hold_roll(ids uuid[]) returns uuid language plpgsql security definer set search_path = '' as $$
declare c uuid := app.couple(); r uuid;
begin
  if c is null then raise exception 'no_couple'; end if;
  -- Thức khuya tới 4 giờ sáng vẫn tính là đêm hôm trước
  insert into public.rolls (couple_id, author, opens_at)
    values (c, auth.uid(), ((now() at time zone 'Asia/Ho_Chi_Minh' - interval '4 hours')::date + 1 + time '08:00') at time zone 'Asia/Ho_Chi_Minh') returning id into r;
  update public.memories m set roll_id = r, waiting = true
    where m.id = any(ids) and m.couple_id = c and m.uploaded_by = auth.uid() and m.status = 'ready' and m.deleted_at is null and m.roll_id is null;
  if not found then raise exception 'empty_roll'; end if;
  return r;
end $$;

-- Mở cho cả hai. Trả về cuộn có nhiều tấm nhất để bày lên bàn.
create function public.open_roll(r uuid) returns uuid language plpgsql security definer set search_path = '' as $$
declare c uuid := app.couple();
begin
  if not exists (select 1 from public.rolls q where q.id = r and q.couple_id = c) then return null; end if;
  update public.rolls q set opened_at = now(), opened_by = auth.uid() where q.id = r and q.opened_at is null;
  update public.memories m set waiting = false where m.roll_id = r and m.waiting;
  insert into public.roll_views values (r, auth.uid()) on conflict do nothing;
  return (select x.reel_id from public.reel_items x join public.memories m on m.id = x.memory_id where m.roll_id = r and m.deleted_at is null group by x.reel_id order by count(*) desc limit 1);
end $$;

-- Cuộn đang chờ, và cuộn người kia đã mở mà mình chưa mở (trong 7 ngày)
create function public.my_rolls() returns table (id uuid, author uuid, total bigint, opens_at timestamptz, opened_by uuid, early boolean)
language sql stable security definer set search_path = '' as $$
  select r.id, r.author, count(*), r.opens_at, r.opened_by, coalesce(r.opened_at < r.opens_at, false)
  from public.rolls r join public.memories m on m.roll_id = r.id and m.deleted_at is null
  where r.couple_id = app.couple() and (r.opened_at is null or (r.opened_at > now() - interval '7 days' and not exists (select 1 from public.roll_views v where v.roll_id = r.id and v.user_id = auth.uid())))
  group by r.id order by r.opens_at, r.created_at
$$;

-- Bản tải về và số dung lượng phải tính cả tấm đang chờ
create or replace function public.archive_usage() returns table (year integer, kind text, trashed boolean, total bigint, bytes bigint)
language sql stable security definer set search_path = '' as $$
  select extract(year from m.taken_at)::integer, m.kind, m.deleted_at is not null, count(*), sum(m.bytes)::bigint
  from public.memories m where m.status = 'ready' and m.couple_id = app.couple() group by 1, 2, 3
$$;

create or replace function public.create_share(ids uuid[], name text, days integer) returns text language plpgsql security definer set search_path = '' as $$
declare c uuid := app.couple(); s uuid; n integer; t text := encode(extensions.gen_random_bytes(24), 'hex');
begin
  if c is null then raise exception 'no_couple'; end if;
  insert into public.shares (couple_id, created_by, token_hash, title, expires_at)
    values (c, auth.uid(), encode(extensions.digest(t, 'sha256'), 'hex'), btrim(name), now() + make_interval(days => least(greatest(days, 1), 90))) returning id into s;
  insert into public.share_items select s, m.id from public.memories m where m.id = any(ids) and m.couple_id = c and m.status = 'ready' and m.deleted_at is null and not m.waiting;
  get diagnostics n = row_count;
  if n = 0 then raise exception 'empty_share'; end if;
  return t;
end $$;

revoke all on function public.hold_roll(uuid[]), public.open_roll(uuid), public.my_rolls() from public, anon, authenticated;
grant execute on function public.hold_roll(uuid[]), public.open_roll(uuid), public.my_rolls() to authenticated;
