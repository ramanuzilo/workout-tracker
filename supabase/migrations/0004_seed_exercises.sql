-- ============================================================
-- EVOLTRA — Migration 0004_seed_exercises.sql
-- Sumber: TECH_SPEC.md §4.5 (Seed exercise library)
--
-- 21 exercise bawaan, semuanya user_id = null dan is_custom = false:
--   12 weight_training  / weighted
--    7 calisthenics     / bodyweight
--    2 calisthenics     / weighted_bodyweight
--
-- `on conflict do nothing` membuat seed idempoten: dijalankan ulang
-- tidak menambah baris, karena ada unique index pada lower(name)
-- untuk user_id null (exercises_builtin_name_key, §4.2).
--
-- Seed dijalankan oleh migration (role owner) sehingga melewati RLS.
-- JANGAN PERNAH mengeksekusi seed dari client (§4.5 catatan).
--
-- File ini BELUM dieksekusi ke database. Push dan verifikasi
-- (supabase login / link / db push) dijalankan pada T1-08.
-- ============================================================

insert into public.exercises (user_id, name, category, tracking_type, is_custom)
values
  (null, 'Bench Press', 'weight_training', 'weighted', false),
  (null, 'Squat', 'weight_training', 'weighted', false),
  (null, 'Deadlift', 'weight_training', 'weighted', false),
  (null, 'Overhead Press', 'weight_training', 'weighted', false),
  (null, 'Barbell Row', 'weight_training', 'weighted', false),
  (null, 'Lat Pulldown', 'weight_training', 'weighted', false),
  (null, 'Dumbbell Curl', 'weight_training', 'weighted', false),
  (null, 'Triceps Pushdown', 'weight_training', 'weighted', false),
  (null, 'Leg Press', 'weight_training', 'weighted', false),
  (null, 'Romanian Deadlift', 'weight_training', 'weighted', false),
  (null, 'Face Pull', 'weight_training', 'weighted', false),
  (null, 'Calf Raise', 'weight_training', 'weighted', false),
  (null, 'Push-up', 'calisthenics', 'bodyweight', false),
  (null, 'Pull-up', 'calisthenics', 'bodyweight', false),
  (null, 'Chin-up', 'calisthenics', 'bodyweight', false),
  (null, 'Dips', 'calisthenics', 'bodyweight', false),
  (null, 'Bodyweight Squat', 'calisthenics', 'bodyweight', false),
  (null, 'Inverted Row', 'calisthenics', 'bodyweight', false),
  (null, 'Glute Bridge', 'calisthenics', 'bodyweight', false),
  (null, 'Weighted Pull-up', 'calisthenics', 'weighted_bodyweight', false),
  (null, 'Weighted Dips', 'calisthenics', 'weighted_bodyweight', false)
on conflict do nothing;
