-- Lõi dữ liệu: cặp đôi, kỷ niệm, cuộn phim, ghi chú, lời mời.
-- Nguyên tắc: trình duyệt không nói chuyện thẳng với database; máy chủ Nuxt gọi bằng phiên của
-- chính người dùng nên RLS vẫn là hàng rào cuối. Chỉ việc nạp tệp mới dùng service_role.

create schema if not exists app;
grant usage on schema app to authenticated, service_role;

create table public.couples (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now()
);

create table public.members (
  -- restrict: xóa tài khoản không được kéo theo mất kỷ niệm chung
  user_id uuid primary key references auth.users on delete restrict,
  couple_id uuid not null references public.couples on delete cascade,
  slot smallint not null check (slot in (0, 1)),
  name text not null check (char_length(btrim(name)) between 1 and 40),
  joined_at timestamptz not null default now(),
  unique (couple_id, slot)
);

create table public.invites (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples on delete cascade,
  token_hash text not null unique, -- chỉ lưu mã băm, lộ database cũng không dùng được link
  created_by uuid not null references public.members on delete cascade,
  expires_at timestamptz not null default now() + interval '7 days',
  used_at timestamptz
);

create table public.memories (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples on delete cascade,
  uploaded_by uuid not null references public.members on delete restrict,
  status text not null default 'uploading' check (status in ('uploading', 'processing', 'ready', 'failed')),
  file_name text not null,
  mime text,
  bytes bigint not null check (bytes > 0),
  client_key text not null, -- dấu vân tay tệp phía trình duyệt, để tải tiếp sau khi mở lại web
  upload_id text,
  part_size integer,
  sha256 text,
  width integer,
  height integer,
  blur text,
  alt text check (char_length(alt) <= 300),
  taken_at timestamp,       -- giờ địa phương lúc chụp, cố ý không có múi giờ
  taken_from text check (taken_from in ('exif', 'user')),
  place text check (char_length(place) <= 120),
  place_from text check (place_from in ('gps', 'user')),
  lat double precision,
  lng double precision,
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index memories_timeline on public.memories (couple_id, taken_at desc, id) where status = 'ready' and deleted_at is null;
create index memories_pending on public.memories (couple_id, client_key) where status in ('uploading', 'processing');
create unique index memories_no_dupe on public.memories (couple_id, sha256) where status = 'ready' and deleted_at is null;

create table public.reels (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples on delete cascade,
  kind text not null default 'auto' check (kind in ('auto', 'undated')),
  title text check (char_length(title) <= 80), -- null: giao diện tự đặt theo nơi chốn và ngày
  pinned boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.reels (couple_id);
create unique index one_undated_reel on public.reels (couple_id) where kind = 'undated';

create table public.reel_items (
  reel_id uuid not null references public.reels on delete cascade,
  memory_id uuid not null references public.memories on delete cascade,
  primary key (reel_id, memory_id)
);
create index on public.reel_items (memory_id);

create table public.notes (
  memory_id uuid not null references public.memories on delete cascade,
  author uuid not null references public.members on delete restrict,
  body text not null check (char_length(body) between 1 and 4000),
  updated_at timestamptz not null default now(),
  primary key (memory_id, author)
);

-- ---------- hàng rào ----------
create function app.couple() returns uuid language sql stable security definer set search_path = '' as
$$ select couple_id from public.members where user_id = auth.uid() $$;
revoke all on function app.couple() from public;
grant execute on function app.couple() to authenticated, service_role;

alter table public.couples enable row level security;
alter table public.members enable row level security;
alter table public.invites enable row level security; -- không có policy: chỉ đi qua hàm bên dưới
alter table public.memories enable row level security;
alter table public.reels enable row level security;
alter table public.reel_items enable row level security;
alter table public.notes enable row level security;

create policy own on public.couples for select to authenticated using (id = (select app.couple()));
create policy own on public.members for select to authenticated using (couple_id = (select app.couple()));
create policy see on public.memories for select to authenticated using (couple_id = (select app.couple()));
create policy edit on public.memories for update to authenticated using (couple_id = (select app.couple())) with check (couple_id = (select app.couple()));
create policy see on public.reels for select to authenticated using (couple_id = (select app.couple()));
create policy edit on public.reels for update to authenticated using (couple_id = (select app.couple())) with check (couple_id = (select app.couple()));
create policy see on public.reel_items for select to authenticated
  using (exists (select 1 from public.reels r where r.id = reel_id and r.couple_id = (select app.couple())));
create policy see on public.notes for select to authenticated
  using (exists (select 1 from public.memories m where m.id = memory_id and m.couple_id = (select app.couple())));
create policy write on public.notes for insert to authenticated
  with check (author = auth.uid() and exists (select 1 from public.memories m where m.id = memory_id and m.couple_id = (select app.couple())));
create policy edit on public.notes for update to authenticated using (author = auth.uid()) with check (author = auth.uid());
create policy remove on public.notes for delete to authenticated using (author = auth.uid());

grant select on public.couples, public.members, public.memories, public.reels, public.reel_items, public.notes to authenticated;
grant update (taken_at, taken_from, place, place_from, alt, deleted_at) on public.memories to authenticated;
grant update (title, pinned) on public.reels to authenticated;
grant insert (memory_id, author, body), update (body, updated_at), delete on public.notes to authenticated;
grant all on all tables in schema public to service_role;

-- ---------- vào nhóm ----------
create function public.create_couple(my_name text) returns void language plpgsql security definer set search_path = '' as $$
declare c uuid;
begin
  if auth.uid() is null then raise exception 'no_session'; end if;
  if exists (select 1 from public.members where user_id = auth.uid()) then return; end if;
  insert into public.couples default values returning id into c;
  insert into public.members (user_id, couple_id, slot, name) values (auth.uid(), c, 0, btrim(my_name));
end $$;

create function public.create_invite() returns text language plpgsql security definer set search_path = '' as $$
declare c uuid := app.couple(); t text := encode(extensions.gen_random_bytes(24), 'hex');
begin
  if c is null then raise exception 'no_couple'; end if;
  if (select count(*) from public.members where couple_id = c) > 1 then raise exception 'full'; end if;
  delete from public.invites where couple_id = c and used_at is null; -- link mới thay link cũ
  insert into public.invites (couple_id, token_hash, created_by)
    values (c, encode(extensions.digest(t, 'sha256'), 'hex'), auth.uid());
  return t;
end $$;

create function public.invite_from(token text) returns text language sql stable security definer set search_path = '' as $$
  select m.name from public.invites i join public.members m on m.user_id = i.created_by
  where i.token_hash = encode(extensions.digest(token, 'sha256'), 'hex') and i.used_at is null and i.expires_at > now()
$$;

create function public.accept_invite(token text, my_name text) returns void language plpgsql security definer set search_path = '' as $$
declare i public.invites;
begin
  if auth.uid() is null then raise exception 'no_session'; end if;
  select * into i from public.invites
    where token_hash = encode(extensions.digest(token, 'sha256'), 'hex') for update;
  if i.id is null or i.used_at is not null or i.expires_at <= now() then raise exception 'bad_invite'; end if;
  if exists (select 1 from public.members where user_id = auth.uid()) then raise exception 'already_member'; end if;
  insert into public.members (user_id, couple_id, slot, name) values (auth.uid(), i.couple_id, 1, btrim(my_name));
  update public.invites set used_at = now() where id = i.id;
exception when unique_violation then raise exception 'full';
end $$;

-- ---------- xếp vào cuộn ----------
-- Ảnh chụp cách nhau dưới 36 giờ, và không quá 100km nếu biết vị trí, thì cùng một dịp.
create function public.file_into_reel(m_id uuid) returns uuid language plpgsql security definer set search_path = '' as $$
declare m public.memories; r uuid;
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
    select x.reel_id into r
    from public.memories o join public.reel_items x on x.memory_id = o.id join public.reels q on q.id = x.reel_id
    where o.couple_id = m.couple_id and q.kind = 'auto' and o.deleted_at is null
      and o.taken_at between m.taken_at - interval '36 hours' and m.taken_at + interval '36 hours'
      and (o.lat is null or m.lat is null or 6371 * 2 * asin(least(1, sqrt(
        sin(radians(o.lat - m.lat) / 2) ^ 2 + cos(radians(o.lat)) * cos(radians(m.lat)) * sin(radians(o.lng - m.lng) / 2) ^ 2))) <= 100)
    order by abs(extract(epoch from o.taken_at - m.taken_at)) limit 1;
    if r is null then insert into public.reels (couple_id) values (m.couple_id) returning id into r; end if;
  end if;
  insert into public.reel_items (reel_id, memory_id) values (r, m.id) on conflict do nothing;
  return r;
end $$;

-- ---------- đọc ----------
create function public.reel_list() returns table (id uuid, kind text, title text, pinned boolean, total bigint, first timestamp, last timestamp, place text, cover uuid)
language sql stable security invoker set search_path = '' as $$
  select r.id, r.kind, r.title, r.pinned, count(*), min(m.taken_at), max(m.taken_at),
    mode() within group (order by m.place), (array_agg(m.id order by m.taken_at nulls last, m.created_at))[1]
  from public.reels r join public.reel_items x on x.reel_id = r.id join public.memories m on m.id = x.memory_id
  where m.status = 'ready' and m.deleted_at is null
  group by r.id
  order by max(m.taken_at) desc nulls last, r.created_at desc
$$;

-- Cuộn bày sẵn khi mở web: đã ghim, rồi ngày này năm xưa, rồi dịp gần nhất
create function public.suggest_reel(today date) returns table (id uuid, reason text)
language sql stable security invoker set search_path = '' as $$
  select q.id, q.reason from (
    (select l.id, 'pinned' as reason, 1 as o from public.reel_list() l where l.pinned limit 1)
    union all
    (select x.reel_id, 'this_day', 2 from public.memories m join public.reel_items x on x.memory_id = m.id
      where m.status = 'ready' and m.deleted_at is null and m.taken_at < today::timestamp - interval '300 days'
        and to_char(m.taken_at, 'MMDD') = to_char(today, 'MMDD') order by m.taken_at desc limit 1)
    union all
    (select l.id, 'latest', 3 from public.reel_list() l limit 1)
  ) q order by q.o limit 1
$$;

-- Các ngày trong một chuyến
create function public.reel_days(r_id uuid) returns table (day date, total bigint)
language sql stable security invoker set search_path = '' as $$
  select m.taken_at::date, count(*) from public.reel_items x join public.memories m on m.id = x.memory_id
  where x.reel_id = r_id and m.status = 'ready' and m.deleted_at is null group by 1 order by 1 nulls last
$$;

-- Chuyến đi có hàng trăm tấm thì bàn chỉ bày tấm tiêu biểu: tấm có ghi chú trước, phần còn lại rải đều
-- theo thời gian. Ảnh chụp liên tiếp cách nhau dưới 10 giây coi như một.
create function public.reel_picks(r_id uuid, size integer) returns table (id uuid)
language sql stable security invoker set search_path = '' as $$
  with a as (
    select m.id, m.taken_at, m.created_at, exists (select 1 from public.notes n where n.memory_id = m.id) as told,
      coalesce(m.taken_at - lag(m.taken_at) over w > interval '10 seconds', true) as fresh
    from public.reel_items x join public.memories m on m.id = x.memory_id
    where x.reel_id = r_id and m.status = 'ready' and m.deleted_at is null
    window w as (order by m.taken_at nulls last, m.created_at, m.id)
  ), b as (select a.*, sum(fresh::int) over (order by taken_at nulls last, created_at, id) as burst from a),
  c as (select distinct on (burst) * from b order by burst, told desc, taken_at, id),
  t as (select c.id from c where told order by burst limit size),
  d as (select c.id, row_number() over (order by burst) - 1 as i, count(*) over () as n from c where c.id not in (select t.id from t)),
  k as (select greatest(size - (select count(*) from t), 0) as want)
  select t.id from t
  union all
  select d.id from d, k where k.want > 0 and (d.n <= k.want or d.i * k.want / d.n <> (d.i - 1) * k.want / d.n or d.i = 0)
  limit size
$$;

revoke all on function public.reel_days(uuid), public.reel_picks(uuid, integer) from public, anon, authenticated;
grant execute on function public.reel_days(uuid), public.reel_picks(uuid, integer) to authenticated;
revoke all on function public.create_couple(text), public.create_invite(), public.invite_from(text), public.accept_invite(text, text),
  public.file_into_reel(uuid), public.reel_list(), public.suggest_reel(date) from public, anon, authenticated;
grant execute on function public.create_couple(text), public.create_invite(), public.accept_invite(text, text), public.reel_list(), public.suggest_reel(date) to authenticated;
grant execute on function public.invite_from(text) to anon, authenticated;
grant execute on function public.file_into_reel(uuid) to service_role;
