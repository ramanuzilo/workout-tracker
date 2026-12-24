// ============================================================
// EVOLTRA — Dashboard API (TECH_SPEC.md §8.4/§8.9, backlog T3-04)
//
// Kontrak `hitungPeriode(period)`:
// - Periode `7`/`30` → rentang lokal N hari terakhir via
//   `rentangHariTerakhir` (§7.4 — `from = today − (N−1)`,
//   `to = today`, komponen lokal sehingga batas tidak bergeser).
// - Periode `'all'` → TANPA filter tanggal; pagination klien
//   `limit: 500` sampai `hasMore = false`, maksimal 10 halaman
//   (5.000 sesi) — MVP §8.4. Jangan memotong diam-diam: bila cap
//   tercapai, `truncated = true` supaya UI menampilkan banner
//   batas ("Ringkasan memuat 5.000 workout terbaru.") alih-alih
//   menyajikan angka seolah-olah menyeluruh.
// - Agregasi client dari `SessionSummary` (sudah dihitung `listSessions`
//   via `sessionVolume` §7): `volume = null` bila TIDAK ADA sesi
//   dengan external load (§7.1 — `null` ≠ `0`); `sessionCount`/
//   `setCount` `0` sah dan tetap `0`.
// - Tanpa filter `user_id` — pembatasan milik pemakai oleh RLS (§6.2).
// - Error Supabase → `mapSupabaseError` (§6.7) — pesan mentah tak
//   pernah sampai ke UI.
// ============================================================

import { listSessions } from '@/features/history/api'
import { rentangHariTerakhir } from '@/lib/date'
import { supabase } from '@/lib/supabase'
import type { DashboardPeriod, SessionSummary } from '@/types/domain'

type Klien = typeof supabase

/** Ukuran halaman ringkasan — MVP §8.4 (500 sesi/halaman). */
export const HAL_SUMMARY = 500

/** Batas pagination klien untuk `'all'` — MVP §8.4 (10 halaman). */
export const MAKS_HALAMAN = 10

/** Hasil agregasi ringkasan (angka murni, tanpa metadata fetch). */
export interface Agregasi {
  sessionCount: number
  setCount: number
  /** `null` bila tidak ada sesi dengan external load (§7.1). */
  volume: number | null
}

export interface RingkasanPeriode extends Agregasi {
  period: DashboardPeriod
  /** Cap 5.000 tercapai → UI wajib menampilkan banner batas (§8.4). */
  truncated: boolean
  /**
   * Seluruh sesi dalam periode (terurut tanggal terbaru, ≤ cap §8.4)
   * — sumber data grafik Dashboard (revisi user 24 Des 2026:
   * aktivitas + volume per workout). Agregasi dihitung dari daftar
   * ini, jadi tidak ada query tambahan.
   */
  items: SessionSummary[]
}

/**
 * Jumlahkan daftar sesi menjadi ringkasan — fungsi murni (mudah diuji).
 *
 * - `volume`: jumlahkan hanya sesi ber-`volume` non-null; bila tidak
 *   ada satu pun (atau daftar kosong) → `null`, bukan `0`.
 * - `sessionCount`/`setCount`: `0` tetap `0` (acceptance T3-04).
 */
export function agregasiRingkasan(items: SessionSummary[]): Agregasi {
  let setCount = 0
  let total = 0
  let adaVolume = false
  for (const s of items) {
    setCount += s.setCount
    if (s.volume !== null) {
      total += s.volume
      adaVolume = true
    }
  }
  return { sessionCount: items.length, setCount, volume: adaVolume ? total : null }
}

/**
 * Hitung ringkasan untuk satu periode (TECH_SPEC.md §8.4).
 *
 * Pagination klien berjalan untuk SEMUA periode (7/30 pada praktiknya
 * cukup satu halaman 500; tetap dilanjutkan bila `hasMore` agar angka
 * tidak pernah dipotong diam-diam) sampai `hasMore = false` atau cap
 * `MAKS_HALAMAN` tercapai → `truncated`.
 *
 * @param period `7` | `30` | `'all'` (§8.9)
 * @param klien  client Supabase (default client app) — untuk test
 * @throws {AppError} bila query gagal (§6.7)
 */
export async function hitungPeriode(
  period: DashboardPeriod,
  klien: Klien = supabase,
): Promise<RingkasanPeriode> {
  const rentang = period === 'all' ? {} : rentangHariTerakhir(period)

  const items: SessionSummary[] = []
  let offset = 0
  let truncated = false

  for (let hal = 1; hal <= MAKS_HALAMAN; hal++) {
    const page = await listSessions(
      { ...rentang, limit: HAL_SUMMARY, offset },
      klien,
    )
    items.push(...page.items)
    if (!page.hasMore) break
    if (hal === MAKS_HALAMAN) {
      truncated = true // cap §8.4 — jangan memotong diam-diam
      break
    }
    offset += HAL_SUMMARY
  }

  return { period, ...agregasiRingkasan(items), truncated, items }
}
