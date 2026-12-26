-- Lúc một tấm thật sự vào kho. created_at là lúc bắt đầu gửi: người kia xem tin giữa chừng thì tấm gửi lâu bị bỏ sót.
alter table public.memories add column ready_at timestamptz;
update public.memories set ready_at = created_at where status = 'ready';

-- Đặt ở đây để mọi đường tải lên đều có. Dòng được nạp sẵn ở trạng thái ready là từ bản sao lưu:
-- giữ giờ cũ, bản sao chưa có cột này thì lấy created_at, để khôi phục xong ảnh cũ không thành ảnh mới.
create function app.mark_ready() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.status <> 'ready' then new.ready_at := null;
  elsif tg_op = 'INSERT' then new.ready_at := coalesce(new.ready_at, new.created_at);
  elsif old.status <> 'ready' then new.ready_at := clock_timestamp();
  end if;
  return new;
end $$;
revoke all on function app.mark_ready() from public, anon, authenticated;
create trigger mark_ready before insert or update of status on public.memories for each row execute function app.mark_ready();
alter table public.memories add constraint memories_ready_at check (status <> 'ready' or ready_at is not null);
create index memories_news on public.memories (uploaded_by, ready_at desc, id) where status = 'ready' and deleted_at is null;

-- Như migration 15 đã làm với ghi chú: chỉ nhận người có phiên còn sống
alter policy write on public.comments
  with check (author = (select app.me()) and exists (select 1 from public.memories m where m.id = memory_id and m.couple_id = (select app.couple()) and not m.waiting and m.status = 'ready' and m.deleted_at is null));
alter policy remove on public.comments using (author = (select app.me()));
alter policy write on public.marks
  with check (author = (select app.me()) and exists (select 1 from public.memories m where m.id = memory_id and m.couple_id = (select app.couple()) and not m.waiting and m.status = 'ready' and m.deleted_at is null));
alter policy edit on public.marks using (author = (select app.me()))
  with check (author = (select app.me()) and exists (select 1 from public.memories m where m.id = memory_id and m.couple_id = (select app.couple()) and not m.waiting and m.status = 'ready' and m.deleted_at is null));
alter policy remove on public.marks using (author = (select app.me()));
