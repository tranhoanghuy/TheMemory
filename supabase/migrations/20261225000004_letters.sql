-- Thư hẹn ngày. Trước ngày mở, database không trả nội dung cho ai, kể cả người viết.
create table public.letters (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples on delete cascade,
  author uuid not null references public.members on delete restrict,
  kind text not null check (kind in ('text', 'audio', 'video')),
  body text check (char_length(body) between 1 and 20000),
  mime text,
  bytes bigint check (bytes > 0),
  opens_on date not null, -- mở lúc 0 giờ, giờ Việt Nam
  created_at timestamptz not null default now(),
  sealed_at timestamptz,  -- null: bản ghi âm, video đang tải lên
  opened_at timestamptz,
  check ((kind = 'text') = (body is not null)),
  check ((kind = 'text') = (bytes is null))
);
create index on public.letters (couple_id, opens_on);

create table public.letter_drafts (
  author uuid primary key references public.members on delete cascade,
  body text not null check (char_length(body) between 1 and 20000),
  opens_on date,
  updated_at timestamptz not null default now()
);

alter table public.letters enable row level security;
alter table public.letter_drafts enable row level security;
create policy opened on public.letters for select to authenticated using (
  couple_id = (select app.couple()) and sealed_at is not null and opens_on <= (now() at time zone 'Asia/Ho_Chi_Minh')::date);
create policy own on public.letter_drafts for all to authenticated using (author = auth.uid()) with check (author = auth.uid());
revoke all on public.letters, public.letter_drafts from anon, authenticated;
grant select on public.letters to authenticated;
grant select, insert, update, delete on public.letter_drafts to authenticated;
grant all on public.letters, public.letter_drafts to service_role;
