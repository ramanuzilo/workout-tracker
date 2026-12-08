-- ============================================================
-- EVOLTRA — Migration 0003_functions.sql
-- Sumber: TECH_SPEC.md §6.4 (save_workout_session) dan
--          TECH_SPEC.md §6.5 (get_previous_sets)
--
-- Keduanya `security invoker` sehingga insert/update/delete tetap
-- melewati RLS sebagai user yang login (§6.4 catatan). Jangan
-- diubah ke `security definer` tanpa audit ulang.
--
-- File ini BELUM dieksekusi ke database. Push dan verifikasi
-- (supabase login / link / db push) dijalankan pada T1-08.
-- ============================================================

create or replace function public.save_workout_session(p_payload jsonb)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_session_id uuid := nullif(p_payload->>'id', '')::uuid;
  v_exercise   jsonb;
  v_set        jsonb;
  v_we_id      uuid;
  v_order      int := 0;
  v_set_number int;
begin
  if jsonb_array_length(coalesce(p_payload->'exercises', '[]'::jsonb)) = 0 then
    raise exception 'workout_requires_exercise' using errcode = 'P0001';
  end if;

  if v_session_id is null then
    insert into public.workout_sessions (user_id, name, workout_date, notes)
    values (
      auth.uid(),
      p_payload->>'name',
      (p_payload->>'workout_date')::date,
      nullif(p_payload->>'notes', '')
    )
    returning id into v_session_id;
  else
    update public.workout_sessions
       set name         = p_payload->>'name',
           workout_date = (p_payload->>'workout_date')::date,
           notes        = nullif(p_payload->>'notes', '')
     where id = v_session_id
       and user_id = auth.uid();

    if not found then
      raise exception 'session_not_found' using errcode = 'P0002';
    end if;

    delete from public.workout_exercises where session_id = v_session_id;
  end if;

  for v_exercise in select * from jsonb_array_elements(p_payload->'exercises')
  loop
    v_order := v_order + 1;

    insert into public.workout_exercises (session_id, exercise_id, exercise_order)
    values (v_session_id, (v_exercise->>'exercise_id')::uuid, v_order)
    returning id into v_we_id;

    v_set_number := 0;
    for v_set in select * from jsonb_array_elements(coalesce(v_exercise->'sets', '[]'::jsonb))
    loop
      v_set_number := v_set_number + 1;
      insert into public.workout_sets (workout_exercise_id, set_number, reps, weight)
      values (
        v_we_id,
        v_set_number,
        (v_set->>'reps')::int,
        (v_set->>'weight')::numeric
      );
    end loop;

    if v_set_number = 0 then
      raise exception 'exercise_requires_set' using errcode = 'P0001';
    end if;
  end loop;

  return v_session_id;
end;
$$;

revoke all on function public.save_workout_session(jsonb) from public;
grant execute on function public.save_workout_session(jsonb) to authenticated;

create or replace function public.get_previous_sets(p_exercise_id uuid)
returns table (
  session_id   uuid,
  workout_date date,
  set_number   int,
  reps         int,
  weight       numeric
)
language sql
stable
security invoker
set search_path = public
as $$
  with last_session as (
    select s.id, s.workout_date, s.created_at
    from public.workout_sessions s
    join public.workout_exercises we on we.session_id = s.id
    where we.exercise_id = p_exercise_id
      and s.user_id = auth.uid()
    order by s.workout_date desc, s.created_at desc
    limit 1
  )
  select we.session_id, ls.workout_date, ws.set_number, ws.reps, ws.weight
  from last_session ls
  join public.workout_exercises we
    on we.session_id = ls.id and we.exercise_id = p_exercise_id
  join public.workout_sets ws on ws.workout_exercise_id = we.id
  order by ws.set_number;
$$;

revoke all on function public.get_previous_sets(uuid) from public;
grant execute on function public.get_previous_sets(uuid) to authenticated;
