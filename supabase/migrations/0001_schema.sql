-- ============================================================
-- EVOLTRA — Migration 0001_schema.sql
-- Sumber: TECH_SPEC.md §4.2 (DDL final)
--
-- Urutan backlog Fase 1:
--   0001_schema.sql        tabel, constraint, index, trigger  (T1-04)
--   0002_rls.sql           RLS + policy                       (T1-05)
--   0003_functions.sql     RPC save_workout_session/get_previous_sets (T1-06)
--   0004_seed_exercises.sql seed 21 exercise bawaan           (T1-07)
--
-- File ini BELUM dieksekusi ke database. Push dan verifikasi
-- (supabase login / link / db push) dijalankan pada T1-08.
-- ============================================================

-- ============================================================
-- exercises: katalog bawaan (user_id NULL) + custom (user_id NOT NULL)
-- ============================================================
create table public.exercises (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid references auth.users(id) on delete cascade,
  name          text not null check (btrim(name) <> ''),
  category      text not null check (category in ('weight_training', 'calisthenics')),
  tracking_type text not null check (tracking_type in ('weighted', 'bodyweight', 'weighted_bodyweight')),
  is_custom     boolean not null default false,
  created_at    timestamptz not null default now(),
  constraint exercises_owner_matches_custom check (
    (is_custom and user_id is not null) or (not is_custom and user_id is null)
  )
);

-- Nama unik per lingkup
create unique index exercises_builtin_name_key
  on public.exercises (lower(name))
  where user_id is null;

create unique index exercises_custom_name_key
  on public.exercises (user_id, lower(name))
  where user_id is not null;

create index exercises_user_id_idx on public.exercises (user_id);

-- ============================================================
-- workout_sessions
-- ============================================================
create table public.workout_sessions (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users(id) on delete cascade,
  name         text not null check (btrim(name) <> ''),
  workout_date date not null default current_date,
  notes        text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index workout_sessions_user_date_idx
  on public.workout_sessions (user_id, workout_date desc, created_at desc);

-- ============================================================
-- workout_exercises
-- ============================================================
create table public.workout_exercises (
  id             uuid primary key default gen_random_uuid(),
  session_id     uuid not null references public.workout_sessions(id) on delete cascade,
  exercise_id    uuid not null references public.exercises(id) on delete restrict,
  exercise_order int not null check (exercise_order > 0),
  created_at     timestamptz not null default now(),
  unique (session_id, exercise_order)
);

create index workout_exercises_session_idx on public.workout_exercises (session_id);
create index workout_exercises_exercise_idx on public.workout_exercises (exercise_id);

-- ============================================================
-- workout_sets
-- ============================================================
create table public.workout_sets (
  id                  uuid primary key default gen_random_uuid(),
  workout_exercise_id uuid not null references public.workout_exercises(id) on delete cascade,
  set_number          int not null check (set_number > 0),
  reps                int not null check (reps > 0),
  weight              numeric(7,2) not null default 0 check (weight >= 0),
  created_at          timestamptz not null default now(),
  unique (workout_exercise_id, set_number)
);

create index workout_sets_exercise_idx on public.workout_sets (workout_exercise_id);

-- ============================================================
-- updated_at trigger
-- ============================================================
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger workout_sessions_set_updated_at
before update on public.workout_sessions
for each row execute function public.set_updated_at();

-- Cegah perubahan tracking_type pada exercise yang sudah dipakai.
create or replace function public.lock_used_exercise_tracking_type()
returns trigger
language plpgsql
as $$
begin
  if new.tracking_type is distinct from old.tracking_type
     and exists (
       select 1 from public.workout_exercises where exercise_id = old.id
     ) then
    raise exception 'Tracking type tidak dapat diubah karena exercise sudah dipakai.'
      using errcode = 'P0003';
  end if;
  return new;
end;
$$;

create trigger exercises_lock_tracking_type
before update on public.exercises
for each row execute function public.lock_used_exercise_tracking_type();
