// ============================================================
// EVOLTRA — Exercise API (TECH_SPEC.md §6.3, §6.6, backlog T2-01)
//
// Kontrak:
// - `listExercises` mengembalikan exercise bawaan + custom milik
//   pengguna; RLS-lah yang membatasi visibilitas (§6.6) — query
//   TIDAK pernah menyertakan filter `user_id` (bocorkan ID pengguna).
// - `search` memakai `ilike` → case-insensitive di server (§6.6).
// - Selalu mengembalikan `is_custom` agar UI bisa menampilkan badge
//   **Bawaan** / **Milik saya** (§6.3, aturan custom exercise).
// - Error Supabase dipetakan ke `AppError` (§6.7); pesan mentah
//   tidak pernah sampai ke UI.
// ============================================================

import { supabase } from '@/lib/supabase'
import { mapSupabaseError } from '@/lib/errors'
import { toExercise, type Exercise, type ExerciseCategory } from '@/types/domain'

/** Lingkup kepemilikan (TECH_SPEC.md §6.3 — `all`/`builtin`/`custom`). */
export type ExerciseOwnership = 'all' | 'builtin' | 'custom'

export interface ListExercisesOptions {
  /** Pencarian nama — case-insensitive (`ilike`), diabaikan bila kosong. */
  search?: string
  category?: ExerciseCategory
  ownership?: ExerciseOwnership
}

/**
 * Daftar exercise terurut nama A–Z (§6.3).
 *
 * Filter bersifat kumulatif: `search` + `category` + `ownership` boleh
 * dipakai bersamaan. Tanpa opsi, hasil = seluruh yang terlihat oleh
 * pengguna (bawaan + custom sendiri).
 */
export async function listExercises(options?: ListExercisesOptions): Promise<Exercise[]> {
  let query = supabase
    .from('exercises')
    .select('id, name, category, tracking_type, is_custom')
    .order('name', { ascending: true })

  const search = options?.search?.trim()
  if (search) query = query.ilike('name', `%${search}%`)
  if (options?.category) query = query.eq('category', options.category)
  if (options?.ownership === 'builtin') query = query.eq('is_custom', false)
  if (options?.ownership === 'custom') query = query.eq('is_custom', true)

  const { data, error } = await query
  if (error) throw mapSupabaseError(error)

  return (data ?? []).map(toExercise)
}
