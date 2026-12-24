// ============================================================
// EVOLTRA — Tipe domain camelCase + mapper snake_case -> camelCase
// Sumber kontrak: TECH_SPEC.md §6.2 (tipe domain) dan §6.6 (bentuk
// query utama, yang menentukan bentuk input mapper).
//
// `src/types/database.ts` adalah hasil `supabase gen types` (T1-09)
// dan TIDAK ditulis tangan. File ini hanya memetakan nama kolom
// snake_case dari database menjadi nama properti camelCase yang
// dipakai UI, termasuk nested session -> exercise -> set.
// ============================================================

import type { Database } from './database'

// ------------------------------------------------------------
// Tipe domain (TECH_SPEC.md §6.2 — jangan diubah)
// ------------------------------------------------------------

export type ExerciseCategory = 'weight_training' | 'calisthenics'
export type TrackingType = 'weighted' | 'bodyweight' | 'weighted_bodyweight'
export type DashboardPeriod = 7 | 30 | 'all'
export type ThemeMode = 'light' | 'dark' | 'system'

export interface Exercise {
  id: string
  name: string
  category: ExerciseCategory
  trackingType: TrackingType
  isCustom: boolean
}

export interface ExerciseInput {
  name: string
  category: ExerciseCategory
  trackingType: TrackingType
}

export interface WorkoutSet {
  id?: string
  setNumber: number
  reps: number
  weight: number
}

export interface WorkoutExercise {
  id?: string
  exerciseId: string
  order: number
  exercise?: Exercise
  sets: WorkoutSet[]
}

export interface WorkoutSession {
  id: string
  name: string
  workoutDate: string // YYYY-MM-DD
  notes: string | null
  exercises: WorkoutExercise[]
}

export interface SessionDraft {
  id?: string
  name: string
  workoutDate: string
  notes: string
  exercises: WorkoutExercise[]
}

export interface SessionSummary {
  id: string
  name: string
  workoutDate: string
  exerciseCount: number
  setCount: number
  volume: number | null
  /**
   * Volume sesi terpecah per kategori exercise (revisi user 24 Des
   * 2026 — grafik Dashboard). `null` bila TIDAK ADA exercise kategori
   * ini dengan external load (§7.1 — `null` ≠ `0`). Kedua field
   * `null` ⇔ `volume` `null`.
   */
  volumeWeightTraining: number | null
  volumeCalisthenics: number | null
}

export interface PreviousSet {
  sessionId: string
  workoutDate: string // YYYY-MM-DD
  setNumber: number
  reps: number
  weight: number
}

export interface ProgressPoint {
  date: string
  topWeight: number | null
  totalReps: number
}

// ------------------------------------------------------------
// Bentuk input mapper
//
// Dipetakan dari Row hasil `supabase gen types`, lalu dipangkas
// sesuai kolom yang benar-benar diselect pada TECH_SPEC.md §6.6.
// Memakai `Pick` agar tipe ikut berubah bila generate ulang.
// ------------------------------------------------------------

type ExerciseRow = Database['public']['Tables']['exercises']['Row']
type WorkoutSetRow = Database['public']['Tables']['workout_sets']['Row']
type WorkoutExerciseRow = Database['public']['Tables']['workout_exercises']['Row']
type WorkoutSessionRow = Database['public']['Tables']['workout_sessions']['Row']

/** Hasil RPC `get_previous_sets` (TECH_SPEC.md §6.5). */
export type PreviousSetRow =
  Database['public']['Functions']['get_previous_sets']['Returns'][number]

/** `select('id, name, category, tracking_type, is_custom')` — §6.6 `listExercises`. */
export type ExerciseSource = Pick<
  ExerciseRow,
  'id' | 'name' | 'category' | 'tracking_type' | 'is_custom'
>

/** `workout_sets (id, set_number, reps, weight)` — §6.6 `getWorkoutSession`. */
export type WorkoutSetSource = Pick<
  WorkoutSetRow,
  'id' | 'set_number' | 'reps' | 'weight'
>

/**
 * `workout_exercises (id, exercise_order, exercises (...), workout_sets (...))`
 * — §6.6 `getWorkoutSession`.
 *
 * `exercise_id` tidak diselect pada §6.6; nilai `exerciseId` diambil dari
 * embed `exercises`. Aman karena kolomnya `not null` dan bertindak sebagai
 * FK dengan `on delete restrict` (§4.2), sehingga embed selalu terisi.
 */
export interface WorkoutExerciseSource {
  id: WorkoutExerciseRow['id']
  exercise_order: WorkoutExerciseRow['exercise_order']
  exercises: ExerciseSource
  workout_sets: WorkoutSetSource[]
}

/** Envelope sesi hasil `getWorkoutSession` — §6.6. */
export interface WorkoutSessionSource {
  id: WorkoutSessionRow['id']
  name: WorkoutSessionRow['name']
  workout_date: WorkoutSessionRow['workout_date']
  notes: WorkoutSessionRow['notes']
  workout_exercises: WorkoutExerciseSource[]
}

// ------------------------------------------------------------
// Mapper snake_case -> camelCase
// ------------------------------------------------------------

/**
 * `category` dan `tracking_type` ter-generate sebagai `string` karena
 * kolomnya bertipe `text`, bukan enum. Nilainya dijaga CHECK constraint
 * `exercises_category_check` dan `exercises_tracking_type_check`
 * (0001_schema.sql), sehingga cast ke union domain tidak pernah
 * melewati nilai di luar daftar.
 */
export function toExercise(source: ExerciseSource): Exercise {
  return {
    id: source.id,
    name: source.name,
    category: source.category as ExerciseCategory,
    trackingType: source.tracking_type as TrackingType,
    isCustom: source.is_custom,
  }
}

export function toWorkoutSet(source: WorkoutSetSource): WorkoutSet {
  return {
    id: source.id,
    setNumber: source.set_number,
    reps: source.reps,
    weight: source.weight,
  }
}

/**
 * Urutan set di-sort di client: nested ordering PostgREST tidak selalu
 * deterministik untuk dua level (TECH_SPEC.md §6.6).
 */
export function toWorkoutExercise(source: WorkoutExerciseSource): WorkoutExercise {
  const sets = source.workout_sets
    .map(toWorkoutSet)
    .sort((a, b) => a.setNumber - b.setNumber)

  return {
    id: source.id,
    exerciseId: source.exercises.id,
    order: source.exercise_order,
    exercise: toExercise(source.exercises),
    sets,
  }
}

export function toWorkoutSession(source: WorkoutSessionSource): WorkoutSession {
  const exercises = source.workout_exercises
    .map(toWorkoutExercise)
    .sort((a, b) => a.order - b.order)

  return {
    id: source.id,
    name: source.name,
    workoutDate: source.workout_date,
    notes: source.notes,
    exercises,
  }
}

export function toPreviousSet(row: PreviousSetRow): PreviousSet {
  return {
    sessionId: row.session_id,
    workoutDate: row.workout_date,
    setNumber: row.set_number,
    reps: row.reps,
    weight: row.weight,
  }
}
