// ============================================================
// EVOLTRA — Progress API (TECH_SPEC.md §6.3 kontrak
// `getExerciseEntries`, §7.2, backlog T3-06)
//
// Kontrak `getExerciseEntries(exerciseId)`:
// - Nested select dua level: `workout_exercises` → embed
//   `workout_sessions!inner(...)` (hanya baris yang benar-benar
//   punya sesi) + `workout_sets(reps, weight)`; SELURUH riwayat
//   exercise itu tanpa pagination (MVP §6.3).
// - Filter HANYA `exercise_id` — "hanya data exercise dan user yang
//   dipilih": pembatasan milik pemakai sepenuhnya oleh RLS (§6.2),
//   query tidak pernah menyertakan filter `user_id`.
// - Urut `workout_date` menaik pada tabel terembed
//   (`referencedTable`, §6.6) — `buildProgressPoints` tetap mengurut
//   ulang, tetapi urutan awal menjaga input teratur.
// - `set_number` tidak dipilih → nomor urut array dipakai sebagai
//   `setNumber` (agregasi §7 komutatif, pola `keSummary` History).
// - Error Supabase dipetakan ke `AppError` (§6.7) — pesan mentah
//   tidak pernah sampai ke UI.
// - Fungsi menerima klien opsional (default client app) agar test
//   integrasi memakai PostgREST tiruan tanpa mengubah kontrak.
// ============================================================

import { mapSupabaseError } from '@/lib/errors'
import { supabase } from '@/lib/supabase'
import type { WorkoutSet } from '@/types/domain'

/** Client app (§6.1) — default semua fungsi API. */
type Klien = typeof supabase

/** Bentuk baris nested hasil select §6.3. */
interface EntriRow {
  session_id?: string
  workout_sets: { reps: number; weight: number }[] | null
  /** `!inner` — selalu terisi pada baris hasil; `null` hanya pengaman tipe. */
  workout_sessions: { id: string; workout_date: string } | null
}

/**
 * Satu entry progres: tanggal sesi + seluruh set exercise itu pada
 * sesi tersebut (input `buildProgressPoints` §7.2).
 */
export interface ExerciseEntry {
  /** `YYYY-MM-DD` — `workout_sessions.workout_date`. */
  date: string
  sets: WorkoutSet[]
}

/**
 * Ambil SELURUH entry `exerciseId` milik pemakai (§6.3).
 *
 * Satu baris = satu kemunculan exercise dalam satu sesi; sesi dengan
 * >1 set menghasilkan satu entry berisi beberapa set. Tanggal yang
 * sama dari sesi berbeda tetap terpisah di sini — penggabungan per
 * tanggal (top set + total reps) menjadi tanggung jawab
 * `buildProgressPoints` (§7.2).
 *
 * @param exerciseId exercise yang sedang dilihat di halaman Progress
 * @param klien      client Supabase (default client app) — untuk test
 * @throws {AppError} bila query gagal (§6.7)
 */
export async function getExerciseEntries(
  exerciseId: string,
  klien: Klien = supabase,
): Promise<ExerciseEntry[]> {
  const { data, error } = await klien
    .from('workout_exercises')
    .select(
      'session_id, workout_sets(reps, weight), workout_sessions!inner(id, workout_date, user_id)',
    )
    .eq('exercise_id', exerciseId)
    .order('workout_date', { referencedTable: 'workout_sessions', ascending: true })

  if (error) throw mapSupabaseError(error)

  const rows = (data ?? []) as unknown as EntriRow[]
  const entries: ExerciseEntry[] = []

  for (const row of rows) {
    const sesi = row.workout_sessions
    if (!sesi) continue // `!inner` menjamin terisi — pengaman tipe saja
    entries.push({
      date: sesi.workout_date,
      sets: (row.workout_sets ?? []).map((set, i) => ({
        setNumber: i + 1,
        reps: set.reps,
        weight: set.weight,
      })),
    })
  }

  return entries
}

/**
 * ID exercise yang PERNAH muncul di sesi pemakai (revisi T4-12 #7,
 * UI_UX_SPEC §6.8 — pemisahan urutan picker Progress).
 *
 * Satu query polos `workout_exercises.select('exercise_id')` tanpa
 * filter client — pembatas milik pemakai sepenuhnya oleh RLS
 * (§6.2, pola yang sama dengan `getExerciseEntries`). Hasil
 * di-`Set` di client (kemunculan ganda = satu ID).
 *
 * Kegagalan query MELEMPAR `AppError` (§6.7) — pemanggil
 * (ProgressPage) memperlakukannya sebagai "tanpa pemisahan"
 * karena grouping bersifat kosmetik; picker tetap berfungsi.
 *
 * @param klien client Supabase (default client app) — untuk test
 * @throws {AppError} bila query gagal (§6.7)
 */
export async function getPerformedExerciseIds(klien: Klien = supabase): Promise<Set<string>> {
  const { data, error } = await klien.from('workout_exercises').select('exercise_id')
  if (error) throw mapSupabaseError(error)
  return new Set((data ?? []).map((row) => row.exercise_id))
}
