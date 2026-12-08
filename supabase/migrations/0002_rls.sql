-- ============================================================
-- EVOLTRA — Migration 0002_rls.sql
-- Sumber: TECH_SPEC.md §5.2 (Policies), prinsip §5.1
--
-- Default deny: tanpa policy yang cocok, akses ditolak (§5.1).
-- Hanya role `authenticated` yang mendapat akses.
-- Child table hanya bisa diakses melalui parent yang dimiliki user.
-- Client tidak boleh bisa membaca exercise custom user lain.
--
-- File ini BELUM dieksekusi ke database. Push dan verifikasi
-- (supabase login / link / db push) dijalankan pada T1-08.
-- ============================================================

-- ============================================================
-- exercises
-- ============================================================
alter table public.exercises enable row level security;

create policy "exercises_select_visible"
on public.exercises for select
to authenticated
using (user_id is null or user_id = (select auth.uid()));

create policy "exercises_insert_own_custom"
on public.exercises for insert
to authenticated
with check (user_id = (select auth.uid()) and is_custom = true);

create policy "exercises_update_own_custom"
on public.exercises for update
to authenticated
using (user_id = (select auth.uid()) and is_custom = true)
with check (user_id = (select auth.uid()) and is_custom = true);

create policy "exercises_delete_own_custom"
on public.exercises for delete
to authenticated
using (user_id = (select auth.uid()) and is_custom = true);

-- ============================================================
-- workout_sessions
-- ============================================================
alter table public.workout_sessions enable row level security;

create policy "sessions_select_own"
on public.workout_sessions for select
to authenticated
using (user_id = (select auth.uid()));

create policy "sessions_insert_own"
on public.workout_sessions for insert
to authenticated
with check (user_id = (select auth.uid()));

create policy "sessions_update_own"
on public.workout_sessions for update
to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

create policy "sessions_delete_own"
on public.workout_sessions for delete
to authenticated
using (user_id = (select auth.uid()));

-- ============================================================
-- workout_exercises
-- ============================================================
alter table public.workout_exercises enable row level security;

create policy "workout_exercises_select_own"
on public.workout_exercises for select
to authenticated
using (
  exists (
    select 1 from public.workout_sessions s
    where s.id = workout_exercises.session_id
      and s.user_id = (select auth.uid())
  )
);

create policy "workout_exercises_insert_own"
on public.workout_exercises for insert
to authenticated
with check (
  exists (
    select 1 from public.workout_sessions s
    where s.id = workout_exercises.session_id
      and s.user_id = (select auth.uid())
  )
  and exists (
    select 1 from public.exercises e
    where e.id = workout_exercises.exercise_id
      and (e.user_id is null or e.user_id = (select auth.uid()))
  )
);

create policy "workout_exercises_update_own"
on public.workout_exercises for update
to authenticated
using (
  exists (
    select 1 from public.workout_sessions s
    where s.id = workout_exercises.session_id
      and s.user_id = (select auth.uid())
  )
)
with check (
  exists (
    select 1 from public.workout_sessions s
    where s.id = workout_exercises.session_id
      and s.user_id = (select auth.uid())
  )
  and exists (
    select 1 from public.exercises e
    where e.id = workout_exercises.exercise_id
      and (e.user_id is null or e.user_id = (select auth.uid()))
  )
);

create policy "workout_exercises_delete_own"
on public.workout_exercises for delete
to authenticated
using (
  exists (
    select 1 from public.workout_sessions s
    where s.id = workout_exercises.session_id
      and s.user_id = (select auth.uid())
  )
);

-- ============================================================
-- workout_sets
-- ============================================================
alter table public.workout_sets enable row level security;

create policy "workout_sets_select_own"
on public.workout_sets for select
to authenticated
using (
  exists (
    select 1
    from public.workout_exercises we
    join public.workout_sessions s on s.id = we.session_id
    where we.id = workout_sets.workout_exercise_id
      and s.user_id = (select auth.uid())
  )
);

create policy "workout_sets_insert_own"
on public.workout_sets for insert
to authenticated
with check (
  exists (
    select 1
    from public.workout_exercises we
    join public.workout_sessions s on s.id = we.session_id
    where we.id = workout_sets.workout_exercise_id
      and s.user_id = (select auth.uid())
  )
);

create policy "workout_sets_update_own"
on public.workout_sets for update
to authenticated
using (
  exists (
    select 1
    from public.workout_exercises we
    join public.workout_sessions s on s.id = we.session_id
    where we.id = workout_sets.workout_exercise_id
      and s.user_id = (select auth.uid())
  )
)
with check (
  exists (
    select 1
    from public.workout_exercises we
    join public.workout_sessions s on s.id = we.session_id
    where we.id = workout_sets.workout_exercise_id
      and s.user_id = (select auth.uid())
  )
);

create policy "workout_sets_delete_own"
on public.workout_sets for delete
to authenticated
using (
  exists (
    select 1
    from public.workout_exercises we
    join public.workout_sessions s on s.id = we.session_id
    where we.id = workout_sets.workout_exercise_id
      and s.user_id = (select auth.uid())
  )
);
