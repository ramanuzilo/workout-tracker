// ============================================================
// EVOLTRA — hook useProgress (TECH_SPEC.md §8.4 tabel hook,
// backlog T3-06)
//
// `useProgress(exerciseId)` = `getExerciseEntries` + `buildProgressPoints`
// (§7.2) → `AsyncState<ProgressPoint[]>` untuk halaman Progress (P07,
// T3-07): metrik weight = top set per tanggal, metrik reps = total
// reps per tanggal.
//
// - `exerciseId = null` (belum memilih exercise) → SKIP: tidak ada
//   permintaan, `data = null`, `loading = false` — halaman menampilkan
//   empty state "pilih exercise" tanpa kerangka skeleton (§8.4).
// - Guard stale: hasil selalu ditandai dengan `exerciseId` pemiliknya;
//   saat pengguna berganti exercise, titik lama TIDAK disajikan sebagai
//   titik exercise baru (pola `useDashboard` T3-04) — hanya data
//   exercise AKTIF yang tampil.
// - `exerciseId` tetap + refetch gagal → data lama dipertahankan
//   (error mempertahankan konteks §11.8); halaman menampilkan banner
//   + Coba lagi.
// - Titik tanpa external load tetap `topWeight = null` (gap chart,
//   §7.1) — hook tidak mengubah nilai apa pun.
// ============================================================

import { getExerciseEntries } from '@/features/progress/api'
import { buildProgressPoints } from '@/lib/calculations'
import { useAsync, type AsyncState } from '@/hooks/useAsync'
import type { ProgressPoint } from '@/types/domain'

/** Hasil fetch bertanda exercise pemiliknya (untuk guard stale). */
interface HasilProgres {
  exerciseId: string
  points: ProgressPoint[]
}

/**
 * Titik progres satu exercise, terurut tanggal naik (§7.2).
 *
 * @param exerciseId id exercise terpilih; `null` saat belum memilih
 *                   → tanpa permintaan, `data = null`
 */
export function useProgress(exerciseId: string | null): AsyncState<ProgressPoint[]> {
  const state = useAsync(async (): Promise<HasilProgres | null> => {
    if (!exerciseId) return null // skip §8.4
    const entries = await getExerciseEntries(exerciseId)
    return { exerciseId, points: buildProgressPoints(entries) }
  }, [exerciseId])

  // Hanya hasil milik exercise AKTIF yang boleh tampil; hasil exercise
  // sebelumnya disembunyikan selama yang baru dimuat (anti stale).
  const data = state.data && state.data.exerciseId === exerciseId ? state.data.points : null

  // Belum memilih exercise → bukan "sedang memuat" (tidak ada yang dimuat).
  const loading = exerciseId ? state.loading : false

  return { ...state, data, loading }
}

export default useProgress
