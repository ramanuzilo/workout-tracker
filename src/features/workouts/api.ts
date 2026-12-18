// ============================================================
// EVOLTRA — Workout API (TECH_SPEC.md §6.3, §6.4, §8.7, §8.8,
// backlog T2-16, T2-19)
//
// Kontrak:
// - `saveWorkoutSession(draft)` memanggil RPC `save_workout_session`
//   dengan payload persis §6.4 (snake_case): `id` null = insert baru,
//   `id` ada = update (last write wins, §8.7#9 — tanpa optimistic
//   locking). `exercise_order` & `set_number` dihitung server dari
//   urutan array (client tidak mengirim).
// - Bodyweight tersimpan `weight = 0` (§7.7) — payload meneruskan
//   nilai draft apa adanya.
// - Return: session id (string uuid) → navigasi ke `/workout/:id`.
// - Error Supabase dipetakan ke `AppError` (§6.7); pesan mentah
//   tidak pernah sampai ke UI. Error RPC khas (`P0001`
//   `workout_requires_exercise` / `exercise_requires_set`,
//   `P0002` `session_not_found`) sudah terpetakan `mapSupabaseError`.
// - Fungsi menerima klien opsional (default client app) agar test
//   integrasi bisa memakai klien akun uji tanpa mengubah kontrak
//   (pola `features/exercises/api.ts`).
// ============================================================

import { AppError, mapSupabaseError } from '@/lib/errors'
import { supabase } from '@/lib/supabase'
import {
  toPreviousSet,
  type ExerciseCategory,
  type PreviousSet,
  type PreviousSetRow,
  type SessionDraft,
  type TrackingType,
  type WorkoutExercise,
  type WorkoutSession,
} from '@/types/domain'

/** Client app (§6.1) — default semua fungsi API. */
type Klien = typeof supabase

/** Bentuk payload RPC §6.4 — dikonversi dari `SessionDraft`.
 *
 * `type` (bukan `interface`) supaya dapat implicit index signature →
 * langsung kompatibel dengan `Json` tanpa cast. */
export type SavePayload = {
  id: string | null
  name: string
  workout_date: string
  notes: string
  exercises: { exercise_id: string; sets: { reps: number; weight: number }[] }[]
}

/** Konversi draft → payload RPC (terpisah agar mudah diuji). */
export function kePayload(draft: SessionDraft): SavePayload {
  return {
    id: draft.id ?? null,
    name: draft.name,
    workout_date: draft.workoutDate,
    notes: draft.notes,
    exercises: draft.exercises.map((entry) => ({
      exercise_id: entry.exerciseId,
      sets: entry.sets.map((set) => ({ reps: set.reps, weight: set.weight })),
    })),
  }
}

// ============================================================
// T2-17 — getWorkoutSession (TECH_SPEC.md §6.6)
// ============================================================

/** Bentuk baris nested `workout_sets` pada select §6.6. */
interface BarisSet {
  id: string
  set_number: number
  reps: number | null
  weight: number | null
}

/** Bentuk baris nested `workout_exercises` pada select §6.6. */
interface BarisExercise {
  id: string
  exercise_order: number
  exercises: {
    id: string
    name: string
    category: ExerciseCategory
    tracking_type: TrackingType
    is_custom: boolean
  } | null
  workout_sets: BarisSet[] | null
}

/** Bentuk baris `workout_sessions` pada select §6.6. */
interface BarisSession {
  id: string
  name: string
  workout_date: string
  notes: string | null
  workout_exercises: BarisExercise[] | null
}

/**
 * Muat satu session lengkap (T2-17, §6.6).
 *
 * - Select nested dua level persis §6.6; `created_at` tidak dipakai
 *   oleh domain sehingga tidak dimapping.
 * - Urutan `workout_exercises` & `workout_sets` di-sort di **client**
 *   (`exercise_order`, `set_number`) — nested ordering PostgREST tidak
 *   deterministik untuk dua level (§6.6).
 * - `id`, `exercise_order`, `set_number` dipakai sebagai sumber urut
 *   dan ID asli (bukan posisi array).
 * - Tidak ada baris (termasuk sesi milik user lain yang disembunyikan
 *   RLS) → `single()` melempar `PGRST116` → `AppError('not_found')`.
 *   Pesan mentah Supabase tidak pernah diteruskan (§6.7).
 */
export async function getWorkoutSession(
  id: string,
  klien: Klien = supabase,
): Promise<WorkoutSession> {
  let res: { data: BarisSession | null; error: unknown }
  try {
    res = await klien
      .from('workout_sessions')
      .select(
        `id, name, workout_date, notes,
        workout_exercises (
          id, exercise_order,
          exercises (id, name, category, tracking_type, is_custom),
          workout_sets (id, set_number, reps, weight)
        )`,
      )
      .eq('id', id)
      .single()
  } catch (err) {
    throw mapSupabaseError(err)
  }
  if (res.error) throw mapSupabaseError(res.error)

  const data = res.data
  if (!data) throw new AppError('not_found', 'Data tidak ditemukan.')

  const exercises: WorkoutExercise[] = [...(data.workout_exercises ?? [])]
    .sort((a, b) => a.exercise_order - b.exercise_order)
    .map((we) => ({
      id: we.id,
      exerciseId: we.exercises?.id ?? '',
      order: we.exercise_order,
      exercise: we.exercises
        ? {
            id: we.exercises.id,
            name: we.exercises.name,
            category: we.exercises.category,
            trackingType: we.exercises.tracking_type,
            isCustom: we.exercises.is_custom,
          }
        : undefined,
      sets: [...(we.workout_sets ?? [])]
        .sort((a, b) => a.set_number - b.set_number)
        .map((s) => ({
          id: s.id,
          setNumber: s.set_number,
          reps: s.reps ?? 0,
          weight: s.weight ?? 0,
        })),
    }))

  return {
    id: data.id,
    name: data.name,
    workoutDate: data.workout_date,
    notes: data.notes ?? '',
    exercises,
  }
}

/**
 * Simpan sesi workout lewat RPC `save_workout_session` (§6.4).
 *
 * - Validasi draft (`validateDraft`) dilakukan pemanggil SEBELUM
 *   fungsi ini (§8.7#1–2); server tetap memvalidasi ulang (≥ 1
 *   exercise, ≥ 1 set per exercise).
 * - Sukses → mengembalikan session id.
 * - Gagal → `AppError` terpetakan (§6.7); draft TIDAK disentuh di
 *   sini — penghapusan draft setelah save sukses ada di halaman
 *   (§8.6).
 */
export async function saveWorkoutSession(
  draft: SessionDraft,
  klien: Klien = supabase,
): Promise<string> {
  try {
    const { data, error } = await klien.rpc('save_workout_session', {
      p_payload: kePayload(draft),
    })
    if (error) throw mapSupabaseError(error)
    return data
  } catch (err) {
    // AppError dari pemetaan di atas diteruskan apa adanya.
    if (err instanceof AppError) throw err
    // Jaringan/exception tak terduga → pemetaan ramah (§6.7).
    throw mapSupabaseError(err)
  }
}

// ============================================================
// T2-19 — deleteWorkoutSession (TECH_SPEC.md §6.3, §8.8)
// ============================================================

/**
 * Hapus satu session (T2-19, §6.3: `delete().eq('id', id)` → void).
 *
 * - Child (`workout_exercises`, `workout_sets`) ikut terhapus via
 *   `on delete cascade` (§5.3) — klien tidak menghapus anak satu
 *   per satu.
 * - RLS `sessions_delete_own` (§5.x): baris milik orang lain tidak
 *   terhapus (0 baris, tanpa error §12.2) — jalur UI-nya tidak
 *   pernah terbuka: sesi orang lain sudah not-found di detail
 *   (T2-18).
 * - Error → `mapSupabaseError` (§6.7); pesan mentah Supabase tidak
 *   pernah sampai ke UI.
 */
export async function deleteWorkoutSession(
  id: string,
  klien: Klien = supabase,
): Promise<void> {
  try {
    const { error } = await klien.from('workout_sessions').delete().eq('id', id)
    if (error) throw mapSupabaseError(error)
  } catch (err) {
    // AppError dari pemetaan di atas diteruskan apa adanya.
    if (err instanceof AppError) throw err
    // Jaringan/exception tak terduga → pemetaan ramah (§6.7).
    throw mapSupabaseError(err)
  }
}

// ============================================================
// T2-20 — getPreviousSets (TECH_SPEC.md §6.3, §6.5 RPC)
// ============================================================

/**
 * Ambil **seluruh set dari sesi terakhir** exercise tersebut
 * (T2-20, §6.5 — bukan hanya satu set terakhir; keputusan D9).
 *
 * - RPC `get_previous_sets(p_exercise_id)` sudah memfilter
 *   `user_id = auth.uid()` (security invoker) dan mengurutkan
 *   `set_number` — klien tidak mengurangi/menyortir ulang.
 * - Hasil snake_case dipetakan `toPreviousSet` → `PreviousSet[]`
 *   (`sessionId`, `workoutDate`, `setNumber`, `reps`, `weight`).
 * - Tanpa riwayat → array kosong (bukan error) — UI menampilkan
 *   empty state "Belum ada riwayat…" (UI_UX §6.5).
 * - Error → `mapSupabaseError` (§6.7); pesan mentah tidak pernah
 *   sampai ke UI.
 */
export async function getPreviousSets(
  exerciseId: string,
  klien: Klien = supabase,
): Promise<PreviousSet[]> {
  let res: { data: PreviousSetRow[] | null; error: unknown }
  try {
    res = await klien.rpc('get_previous_sets', { p_exercise_id: exerciseId })
  } catch (err) {
    throw mapSupabaseError(err)
  }
  if (res.error) throw mapSupabaseError(res.error)
  return (res.data ?? []).map(toPreviousSet)
}

export default saveWorkoutSession
