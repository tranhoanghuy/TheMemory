-- Mỗi người có lần mở thư của riêng mình. Cột letters.opened_at cũ giữ nguyên nhưng không còn dùng.
create table public.letter_views (
  letter_id uuid not null references public.letters on delete cascade,
  user_id uuid not null references public.members on delete cascade,
  opened_at timestamptz not null default now(),
  primary key (letter_id, user_id)
);
alter table public.letter_views enable row level security; -- không có policy: chỉ đi qua máy chủ
revoke all on public.letter_views from anon, authenticated;
grant all on public.letter_views to service_role;
-- Thư cũ không ghi ai đã mở. Coi như người viết đã mở; người nhận được báo lại một lần, còn hơn lỡ mất lá thư.
insert into public.letter_views (letter_id, user_id, opened_at) select id, author, opened_at from public.letters where opened_at is not null;
