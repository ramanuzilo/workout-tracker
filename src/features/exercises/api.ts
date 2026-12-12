// ============================================================
// EVOLTRA — Exercise API (TECH_SPEC.md §6.3, §6.6, backlog
// T2-01 + T2-04)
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
//
// CRUD custom exercise (T2-04, §6.3 "Aturan custom exercise"):
// - nama dinormalisasi `btrim`, dicek unik terhadap **bawaan +
//   custom sendiri** memakai `lower(btrim(name))` — duplikat custom
//   vs bawaan tidak bisa dijangkau index parsial, jadi wajib dicek
//   di API; balapan dicegah index unik (23505 dipetakan juga).
// - `createExercise` menulis `user_id = auth.uid()` + `is_custom =
//   true` (RLS `with check` menjamin keduanya sama).
// - `updateExercise`/`deleteExercise` hanya menembus custom milik
//   sendiri; baris tak terlihat (bawaan / milik orang lain) → null →
//   `not_found` (§6.7 PGRST116).
// - `23505`, `23503`, `P0003` dipetakan ke pesan khas exercise
//   (`PESAN_EXERCISE`), bukan pesan generik.
// - Fungsi menerima klien opsional (default client app) agar test
//   integrasi bisa memakai klien akun uji tanpa mengubah kontrak.
// ============================================================

import { AppError, mapSupabaseError } from '@/lib/errors'
import { supabase } from '@/lib/supabase'
import {
  toExercise,
  type Exercise,
  type ExerciseCategory,
  type ExerciseInput,
} from '@/types/domain'

/** Lingkup kepemilikan (TECH_SPEC.md §6.3 — `all`/`builtin`/`custom`). */
export type ExerciseOwnership = 'all' | 'builtin' | 'custom'

/** Client app (§6.1) — dipakai sebagai default semua fungsi API. */
type Klien = typeof supabase

/** Copy khas exercise (UI_UX §6.12 O07/O08) — satu sumber. */
export const PESAN_EXERCISE = {
  namaDuplikat: 'Nama exercise sudah ada. Gunakan nama lain.',
  trackingTerkunci: 'Tipe tracking tidak dapat diubah karena exercise sudah dipakai.',
  hapusTerpakai: 'Exercise tidak dapat dihapus karena masih dipakai di workout.',
} as const

const KOLOM_EXERCISE = 'id, name, category, tracking_type, is_custom'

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
    .select(KOLOM_EXERCISE)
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

// ------------------------------------------------------------
// CRUD custom exercise (T2-04, §6.3)
// ------------------------------------------------------------

/** Kunci perbandingan nama: `lower(btrim(name))` (§6.3). */
function kunciNama(nama: string): string {
  return nama.trim().toLowerCase()
}

/**
 * Petakan error penulisan exercise: kode khas exercise dulu
 * (`23505`, `23503`, `P0003`), selebihnya ke pemetaan umum §6.7.
 */
function mapExerciseError(error: unknown): AppError {
  const kode = (error as { code?: string } | null)?.code
  if (kode === '23505') {
    return new AppError('validation', PESAN_EXERCISE.namaDuplikat, error)
  }
  if (kode === '23503') {
    return new AppError('validation', PESAN_EXERCISE.hapusTerpakai, error)
  }
  if (kode === 'P0003') {
    return new AppError('validation', PESAN_EXERCISE.trackingTerkunci, error)
  }
  return mapSupabaseError(error)
}

/**
 * Tolak nama yang sudah dipakai exercise bawaan atau custom sendiri
 * (case-insensitive, abaikan spasi tepi). `kecualiId` dipakai saat
 * update agar nama sendiri tidak dianggap duplikat.
 *
 * Pengecekan di API karena duplikat custom terhadap bawaan tidak
 * melanggar index unik mana pun (§6.3); balapan tetap dicegah index
 * unik + pemetaan `23505`.
 */
async function pastikanNamaUnik(
  klien: Klien,
  nama: string,
  kecualiId?: string,
): Promise<void> {
  const { data, error } = await klien.from('exercises').select('id, name')
  if (error) throw mapExerciseError(error)

  const kunci = kunciNama(nama)
  const bentrok = (data ?? []).find(
    (baris) => baris.id !== kecualiId && kunciNama(baris.name) === kunci,
  )
  if (bentrok) {
    throw new AppError('validation', PESAN_EXERCISE.namaDuplikat)
  }
}

/** Baris yang tidak terlihat RLS (bawaan / milik orang lain). */
function tidakDitemukan(): AppError {
  return mapSupabaseError({ code: 'PGRST116' })
}

/**
 * Tambah custom exercise (§6.3).
 *
 * Menulis `user_id = auth.uid()` (dari sesi client) + `is_custom =
 * true`; RLS `with check (user_id = auth.uid() and is_custom = true)`
 * adalah penjaga terakhir bila klien mengirim nilai salah.
 */
export async function createExercise(
  input: ExerciseInput,
  klien: Klien = supabase,
): Promise<Exercise> {
  const nama = input.name.trim() // btrim (§6.3)

  const { data: sesi, error: eSesi } = await klien.auth.getSession()
  if (eSesi || !sesi?.session) {
    throw new AppError('auth', 'Sesi Anda berakhir. Silakan login kembali.', eSesi)
  }

  await pastikanNamaUnik(klien, nama)

  const { data, error } = await klien
    .from('exercises')
    .insert({
      name: nama,
      category: input.category,
      tracking_type: input.trackingType,
      user_id: sesi.session.user.id,
      is_custom: true,
    })
    .select(KOLOM_EXERCISE)
    .single()

  if (error) throw mapExerciseError(error)
  return toExercise(data)
}

/**
 * Ubah custom exercise milik sendiri (§6.3).
 *
 * Urutan: baca baris (null → tidak ditemukan) → cek nama unik →
 * bila `tracking_type` berubah dan exercise sudah dipakai, tolak
 * lebih dulu (trigger DB `P0003` adalah jaring pengaman kedua) →
 * update.
 */
export async function updateExercise(
  id: string,
  input: ExerciseInput,
  klien: Klien = supabase,
): Promise<Exercise> {
  const nama = input.name.trim()

  const { data: kini, error: eKini } = await klien
    .from('exercises')
    .select('id, name, tracking_type, is_custom')
    .eq('id', id)
    .maybeSingle()
  if (eKini) throw mapExerciseError(eKini)
  if (!kini) throw tidakDitemukan()

  await pastikanNamaUnik(klien, nama, id)

  const { data: dipakai, error: ePakai } = await klien
    .from('workout_exercises')
    .select('id')
    .eq('exercise_id', id)
    .limit(1)
  if (ePakai) throw mapExerciseError(ePakai)

  if ((dipakai ?? []).length > 0 && input.trackingType !== kini.tracking_type) {
    throw new AppError('validation', PESAN_EXERCISE.trackingTerkunci)
  }

  const { data, error } = await klien
    .from('exercises')
    .update({
      name: nama,
      category: input.category,
      tracking_type: input.trackingType,
    })
    .eq('id', id)
    .select(KOLOM_EXERCISE)
    .maybeSingle()
  if (error) throw mapExerciseError(error)
  if (!data) throw tidakDitemukan()

  return toExercise(data)
}

/**
 * Hapus custom exercise milik sendiri (§6.3).
 *
 * `on delete restrict` menolak bila masih dipakai sesi → `23503`
 * dipetakan ke pesan ramah. Baris tak terlihat (bawaan / milik
 * orang lain / sudah terhapus) → tidak ada baris → `not_found`.
 */
export async function deleteExercise(id: string, klien: Klien = supabase): Promise<void> {
  const { data, error } = await klien.from('exercises').delete().eq('id', id).select('id')
  if (error) throw mapExerciseError(error)
  if (!data || data.length === 0) throw tidakDitemukan()
}

/**
 * Apakah exercise sudah direferensikan `workout_exercises`?
 *
 * Dipakai form edit O07 (T2-05, TECH_SPEC §9.3) untuk menonaktifkan
 * radio tipe tracking lebih dulu di UI; API `updateExercise` tetap
 * menjadi penjaga terakhir (pra-check + trigger `P0003`).
 *
 * RLS `workout_exercises` hanya memperlihatkan sesi milik pengguna
 * sendiri — cukup, karena hanya sesi sendiri yang bisa mereferensikan
 * custom exercise sendiri.
 */
export async function isExerciseUsed(id: string, klien: Klien = supabase): Promise<boolean> {
  const { data, error } = await klien
    .from('workout_exercises')
    .select('id')
    .eq('exercise_id', id)
    .limit(1)
  if (error) throw mapExerciseError(error)
  return (data ?? []).length > 0
}
