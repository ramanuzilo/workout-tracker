-- ============================================================
-- EVOLTRA — penghapusan data user (TECH_SPEC.md §13.7, backlog T5-01)
--
-- Catatan deviasi penamaan (pola T4-08): TECH_SPEC §13.7 menulis
-- file `0006_delete_my_data.sql`, tetapi nomor 0006 sudah dipakai
-- `0006_analytics.sql` (T4-08) — file ini memakai nomor urut
-- berikutnya (`0007`). Deviasi dicatat di DEVELOPMENT_BACKLOG T5-01.
--
-- Kontrak:
-- - `security invoker` → keputusan hapus sepenuhnya oleh RLS
--   (`analytics_delete_own`, `sessions_delete_own`,
--   `exercises_delete_own_custom`); tidak ada jalur hak istimewa.
-- - Grant HANYA ke `authenticated`; `public` dicabut (pola
--   `0005_revoke_function_anon.sql`).
-- - `auth.users` TIDAK disentuh di sini (butuh hak admin) —
--   langkah admin didokumentasikan di docs/OPERATIONS.md §9.
-- - Urutan delete mengikuti FK:
--     1. analytics_events  (FK → auth.users `set null`; policy
--        `analytics_delete_own` sudah disiapkan di 0006)
--     2. workout_sessions  (cascade child §5.3: workout_exercises,
--        workout_sets — melepas `on delete restrict` dari
--        workout_exercises → exercises)
--     3. exercises         (hanya `user_id = auth.uid()` = custom;
--        exercise bawaan `user_id IS NULL` tidak pernah cocok)
-- ============================================================

create or replace function public.delete_my_data()
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  delete from public.analytics_events where user_id = auth.uid();
  delete from public.workout_sessions where user_id = auth.uid();
  delete from public.exercises where user_id = auth.uid();
end;
$$;

revoke all on function public.delete_my_data() from public;
grant execute on function public.delete_my_data() to authenticated;
