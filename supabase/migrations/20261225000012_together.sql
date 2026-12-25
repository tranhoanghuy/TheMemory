-- Ngày quen nhau: chung cho hai người, ai cũng sửa được, để trống cũng được
alter table public.couples add column together_since date check (together_since >= date '1900-01-01');
create policy edit on public.couples for update to authenticated using (id = (select app.couple())) with check (id = (select app.couple()));
grant update (together_since) on public.couples to authenticated;
