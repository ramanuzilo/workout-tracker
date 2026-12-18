// ============================================================
// EVOLTRA — hook usePreviousSets (TECH_SPEC.md §8.4, backlog T2-20)
//
// - Mengembalikan `AsyncState<PreviousSet[]>` (§8.4) untuk modal
//   **Copy Previous** (O02, UI_UX §6.5).
// - `exerciseId = null` → tidak memanggil RPC (resolves kosong);
//   modal membuka dengan id terisi sehingga fetch terjadi tepat
//   saat modal dibuka (§8.4: "dipanggil saat modal copy dibuka").
// - Tanpa riwayat → array kosong, BUKAN error — empty state
//   "Belum ada riwayat untuk exercise ini." ditangani modal.
// - Loading/error/refetch dikelola `useAsync` — halaman/modal
//   menangani skeleton, "Riwayat gagal dimuat." + Coba lagi.
// ============================================================

import { getPreviousSets } from '@/features/workouts/api'
import { useAsync, type AsyncState } from '@/hooks/useAsync'
import type { PreviousSet } from '@/types/domain'

/**
 * Ambil seluruh set dari sesi terakhir `exerciseId` (§6.5 RPC
 * `get_previous_sets`, keputusan D9: seluruh set sesi terakhir).
 *
 * @param exerciseId id exercise yang sedang dibuka di modal copy;
 *                   `null` saat modal tertutup → tanpa permintaan.
 */
export function usePreviousSets(exerciseId: string | null): AsyncState<PreviousSet[]> {
  return useAsync(
    () => (exerciseId ? getPreviousSets(exerciseId) : Promise.resolve([])),
    [exerciseId],
  )
}

export default usePreviousSets
