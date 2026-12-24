// ============================================================
// EVOLTRA — History API (TECH_SPEC.md §6.6, §6.7, backlog T3-01)
//
// Kontrak `listSessions(options)` (§6.6):
// - Query ringan: `select('id, name, workout_date,
//   workout_exercises(exercises(category), workout_sets(reps,
//   weight))')` — nested select tiga level; kategori exercise ikut
//   dipilih agar sesi dapat dipecah per kategori pada grafik
//   Dashboard (revisi user 24 Des 2026). Urutan anak TIDAK
//   diandalkan karena agregasi (exerciseCount, setCount, volume)
//   komutatif terhadap urutan.
// - Urut `workout_date desc` lalu `created_at desc` (sesuai index
//   `(user_id, workout_date desc, created_at desc)` §6.1).
// - Ambil `limit + 1` baris via `range(offset, offset + limit)`;
//   `hasMore` = jumlah baris hasil > `limit`, baris ekstra dibuang
//   sebelum dikembalikan ke UI.
// - Filter tanggal (`from`/`to`) memakai string ISO `YYYY-MM-DD`
//   langsung (PostgREST `gte`/`lte` pada kolom `date`).
// - TANPA filter `user_id` — pembatasan milik pemakai sepenuhnya
//   oleh RLS (§6.2, acceptance T3-01 "hanya session milik user").
// - Agregasi dihitung client dengan fungsi murni §7
//   (`sessionVolume`): `volume = null` bila tanpa external load.
// - Error Supabase dipetakan ke `AppError` (§6.7) — pesan mentah
//   tidak pernah sampai ke UI.
// - Fungsi menerima klien opsional (default client app) agar test
//   bisa memakai backend tiruan tanpa mengubah kontrak.
// ============================================================

import { sessionVolume, volumePerKategori } from '@/lib/calculations'
import { mapSupabaseError } from '@/lib/errors'
import { supabase } from '@/lib/supabase'
import type { ExerciseCategory, SessionSummary } from '@/types/domain'

/** Client app (§6.1) — default semua fungsi API. */
type Klien = typeof supabase

export interface ListSessionsOptions {
  /** Filter `workout_date >= from` — string ISO `YYYY-MM-DD`. */
  from?: string
  /** Filter `workout_date <= to` — string ISO `YYYY-MM-DD`. */
  to?: string
  /** Ukuran halaman; default 30 (§6.6). */
  limit?: number
  /** Offset halaman; default 0 (§6.6). */
  offset?: number
}

export interface ListSessionsResult {
  items: SessionSummary[]
  /** Ada halaman berikutnya (baris ke-`limit + 1` ditemukan). */
  hasMore: boolean
}

/**
 * Bentuk baris nested hasil select §6.6. `set_number` sengaja tidak
 * dipilih (agregasi komutatif); `workout_sets` di-map ke
 * `WorkoutSet` dengan nomor urut array — tidak mempengaruhi
 * `sessionVolume`/`setCount` (lihat `keSummary`).
 */
interface SesiRow {
  id: string
  name: string
  workout_date: string
  workout_exercises:
    | {
        // Banyak-ke-satu → objek; `null` hanya bila baris exercise
        // hilang (FK longgar) — kategori tak diketahui → fallback
        // `weight_training` (kategori bawaan produk).
        exercises: { category: string } | null
        workout_sets: { reps: number; weight: number }[]
      }[]
    | null
}

/** Baris → `SessionSummary` (agregasi client §7 — terpisah agar mudah diuji). */
export function keSummary(row: SesiRow): SessionSummary {
  const entries = (row.workout_exercises ?? []).map((we) => ({
    // `set_number` tidak ikut terpilih; nomor urut array cukup untuk
    // tipe `WorkoutSet` dan tidak memengaruhi volume/count (§7).
    category: (we.exercises?.category ?? 'weight_training') as ExerciseCategory,
    sets: (we.workout_sets ?? []).map((set, i) => ({
      setNumber: i + 1,
      reps: set.reps,
      weight: set.weight,
    })),
  }))
  const perKategori = volumePerKategori(entries)
  return {
    id: row.id,
    name: row.name,
    workoutDate: row.workout_date,
    exerciseCount: entries.length,
    setCount: entries.reduce((n, e) => n + e.sets.length, 0),
    volume: sessionVolume(entries),
    volumeWeightTraining: perKategori.weightTraining,
    volumeCalisthenics: perKategori.calisthenics,
  }
}

/**
 * Daftar sesi workout dengan pagination & filter tanggal (§6.6).
 *
 * @param options filter/pagination (default `limit` 30, `offset` 0)
 * @param klien   client Supabase (default client app) — untuk test
 * @throws {AppError} bila query gagal (§6.7)
 */
export async function listSessions(
  options: ListSessionsOptions = {},
  klien: Klien = supabase,
): Promise<ListSessionsResult> {
  const limit = options.limit ?? 30
  const offset = options.offset ?? 0

  let query = klien
    .from('workout_sessions')
    .select(
      'id, name, workout_date, workout_exercises(exercises(category), workout_sets(reps, weight))',
    )
    .order('workout_date', { ascending: false })
    .order('created_at', { ascending: false })
    .range(offset, offset + limit) // ambil limit + 1 untuk hasMore

  if (options.from) query = query.gte('workout_date', options.from)
  if (options.to) query = query.lte('workout_date', options.to)

  const { data, error } = await query
  if (error) throw mapSupabaseError(error)

  const rows = (data ?? []) as unknown as SesiRow[]
  const hasMore = rows.length > limit
  const tampil = hasMore ? rows.slice(0, limit) : rows

  return { items: tampil.map(keSummary), hasMore }
}

/**
 * Jumlah TOTAL sesi workout milik pemakai — tanpa filter tanggal
 * (counter header History §6.7 "18 workout"; acceptance T3-03:
 * filter tidak mengubah angka di luar daftar).
 *
 * `head: true` + `count: 'exact'` → hanya baris hitungan yang
 * dikirim (hemat untuk riwayat panjang). Pembatasan milik pemakai
 * oleh RLS (§6.2) — tanpa filter client.
 *
 * @param klien client Supabase (default client app) — untuk test
 * @throws {AppError} bila query gagal (§6.7)
 */
export async function countSessions(klien: Klien = supabase): Promise<number> {
  const { count, error } = await klien
    .from('workout_sessions')
    .select('id', { count: 'exact', head: true })
  if (error) throw mapSupabaseError(error)
  return count ?? 0
}
