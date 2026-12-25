-- Đang xóa hẳn: đánh dấu trước khi xóa tệp đầu tiên. Kho tệp lỗi giữa chừng thì dòng này còn lại để lượt dọn sau làm tiếp.
alter table public.memories add column purging_at timestamptz; -- lần thử xóa gần nhất; người dùng không có quyền ghi cột này
-- Tệp có thể đã mất một phần nên không ai lấy tấm này ra khỏi thùng rác được nữa, kể cả khi sửa thẳng deleted_at
alter table public.memories add constraint purging_stays_deleted check (purging_at is null or deleted_at is not null);
create index memories_purging on public.memories (purging_at) where purging_at is not null;
