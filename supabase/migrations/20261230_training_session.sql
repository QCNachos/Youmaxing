-- Nullable additions preserve old rows and existing ownership policies.
alter table public.training_logs
  add column if not exists session_day date,
  add column if not exists session_details jsonb;
create index if not exists training_logs_owner_day_idx
  on public.training_logs (user_id, session_day desc);
