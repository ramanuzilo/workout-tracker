// ============================================================
// EVOLTRA — hook useDashboard (TECH_SPEC.md §8.4, §8.9, backlog T3-04)
//
// Menggabungkan `hitungPeriode(period)` (ringkasan per periode —
// 7/30 `'all'`, pagination klien sampai habis / cap 5.000 §8.4) dan
// `countSessions()` (TOTAL tanpa filter) menjadi satu
// `AsyncState<DashboardSummary>`:
//
// - `hasAnyData` — ada sesi sama sekali; membedakan empty state
//   besar ("Belum ada workout") dari banner "periode kosong" (§6.2).
// - `hasDataInPeriod` — ada sesi pada periode aktif.
// - Perubahan periode memicu refetch; ringkasan periode LAMA
//   disembunyikan (`data = null` selama loading) sehingga angka lama
//   tidak pernah disajikan sebagai data periode baru (acceptance
//   T3-04). Refetch pada periode yang sama mempertahankan data lama
//   (error → banner, kartu yang sudah tampil tetap ada §6.2).
// - Kedua query dijalankan paralel; salah satu gagal → `error`
//   AppError (§6.7) → halaman menampilkan ErrorState + Coba lagi.
// ============================================================

import { hitungPeriode } from '@/features/dashboard/api'
import { countSessions } from '@/features/history/api'
import { useAsync, type AsyncState } from '@/hooks/useAsync'
import type { DashboardPeriod, SessionSummary } from '@/types/domain'

export interface DashboardSummary {
  period: DashboardPeriod
  sessionCount: number
  setCount: number
  /** `null` bila tidak ada sesi dengan external load (§7.1). */
  volume: number | null
  /** Cap 5.000 tercapai → banner batas §8.4. */
  truncated: boolean
  /** Ada sesi sama sekali (tanpa filter periode). */
  hasAnyData: boolean
  /** Ada sesi pada periode aktif. */
  hasDataInPeriod: boolean
  /**
   * Seluruh sesi dalam periode — sumber grafik Dashboard
   * (revisi user 24 Des 2026). Terurut tanggal terbaru.
   */
  items: SessionSummary[]
}

/**
 * Ringkasan Dashboard untuk satu periode (§8.9).
 *
 * @param period `7` (default wireframe), `30`, atau `'all'` (§6.2)
 */
export function useDashboard(period: DashboardPeriod): AsyncState<DashboardSummary> {
  const state = useAsync(async (): Promise<DashboardSummary> => {
    const [ringkasan, total] = await Promise.all([
      hitungPeriode(period),
      countSessions(),
    ])
    return {
      ...ringkasan,
      hasAnyData: total > 0,
      hasDataInPeriod: ringkasan.sessionCount > 0,
    }
  }, [period])

  // `useAsync` sengaja mempertahankan data lama saat loading (anti
  // kedip); untuk data periode lain itu justru menyesatkan → jadikan
  // null sampai hasil periode AKTIF tiba.
  const data = state.data && state.data.period === period ? state.data : null

  return { ...state, data }
}
