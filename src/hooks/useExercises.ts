// ============================================================
// EVOLTRA — hook useExercises (TECH_SPEC.md §8.4, backlog T2-01)
//
// - Mengembalikan `AsyncState<Exercise[]>` (§8.4): halaman menangani
//   loading (skeleton), error (ErrorState + retry), dan empty.
// - Pencarian di-debounce 300 ms (§8.4) agar mengetik tidak
//   memicu query tiap karakter; filter kategori/ownership langsung
//   memicu fetch ulang tanpa debounce.
// - Tidak ada cache lintas komponen — invalidasi lewat sinyal
//   `invalidateExerciseList()` (T2-04) yang memicu `refetch()` di
//   semua instance; refetch manual tetap bisa lewat `refetch()`.
// ============================================================

import { useEffect, useState } from 'react'
import { listExercises, type ExerciseOwnership } from '@/features/exercises/api'
import { subscribeExerciseList } from '@/features/exercises/invalidation'
import { useAsync, type AsyncState } from '@/hooks/useAsync'
import type { Exercise, ExerciseCategory } from '@/types/domain'

export interface ExerciseFilters {
  search?: string
  category?: ExerciseCategory
  ownership?: ExerciseOwnership
}

/** Debounce pencarian (TECH_SPEC.md §8.4). */
const DEBOUNCE_MS = 300

/**
 * Ambil daftar exercise sesuai filter.
 *
 * `filters.search` di-debounce 300 ms; perubahan `category`/`ownership`
 * langsung memicu fetch. Pencarian awal (mount) tidak ikut ter-debounce
 * karena nilai awalnya sudah sama.
 *
 * Berlangganan invalidasi (T2-04): setelah mutasi CRUD sukses,
 * `invalidateExerciseList()` memicu `refetch()` di semua instance yang
 * hidup — sehingga "daftar di-refetch setelah mutasi sukses" terpenuhi
 * tanpa hook antar-halaman.
 */
export function useExercises(filters?: ExerciseFilters): AsyncState<Exercise[]> {
  const search = filters?.search ?? ''
  const category = filters?.category ?? ''
  const ownership = filters?.ownership ?? 'all'

  const [searchTertunda, setSearchTertunda] = useState(search)

  useEffect(() => {
    const timer = setTimeout(() => setSearchTertunda(search), DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [search])

  const state = useAsync(
    () =>
      listExercises({
        search: searchTertunda.trim() || undefined,
        category: category || undefined,
        ownership,
      }),
    [searchTertunda, category, ownership],
  )
  const { refetch } = state

  useEffect(() => subscribeExerciseList(refetch), [refetch])

  return state
}
