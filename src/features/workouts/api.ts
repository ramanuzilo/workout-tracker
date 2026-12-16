// ============================================================
// EVOLTRA — Workout API (TECH_SPEC.md §6.4, §8.7, backlog T2-16)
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
import type { SessionDraft } from '@/types/domain'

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

export default saveWorkoutSession
