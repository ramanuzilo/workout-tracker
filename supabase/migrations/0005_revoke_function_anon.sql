-- ============================================================
-- EVOLTRA — Migration 0005_revoke_function_anon.sql
--
-- Latar: TECH_SPEC.md §6.4 dan §6.5 menutup RPC dengan
--     revoke all on function ... from public;
--     grant execute on function ... to authenticated;
-- tetapi Supabase menyetel default privileges di schema public:
--     grant execute on functions to anon, authenticated, service_role
-- sehingga `create or replace function` sudah lahir dengan entri
-- `anon=X` di ACL. Perintah `revoke ... from public` hanya mencabut
-- peran pseudo PUBLIC yang memang tidak punya entri, sehingga tidak
-- berpengaruh. Akibatnya role `anon` tetap bisa memanggil RPC —
-- menyimpang dari syarat T1-06 "hanya di-grant ke authenticated".
--
-- Migration ini mencabut `anon` saja. `service_role` tetap dipertahankan
-- (dipakai backend/CI, §5.4) dan `authenticated` ditegaskan ulang.
--
-- Catatan: berdampak nol terhadap keamanan data saat ini, karena
-- keempat tabel RLS-enabled dan ke-16 policy hanya untuk role
-- `authenticated` (default deny bagi `anon`). Ini pemulihan lapis
-- kedua, bukan perbaikan kebocoran.
--
-- Dieksekusi bersama 0001-0004 pada T1-08 (supabase db push).
-- ============================================================

revoke all on function public.save_workout_session(jsonb) from public, anon;
revoke all on function public.get_previous_sets(uuid) from public, anon;

grant execute on function public.save_workout_session(jsonb) to authenticated;
grant execute on function public.get_previous_sets(uuid) to authenticated;
