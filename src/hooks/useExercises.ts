// ============================================================
// EVOLTRA — hook useExercises (TECH_SPEC.md §8.4, backlog T2-01)
//
// - Mengembalikan `AsyncState<Exercise[]>` (§8.4): halaman menangani
//   loading (skeleton), error (ErrorState + retry), dan empty.
// - Pencarian di-debounce 300 ms (§8.4) agar mengetik tidak
//   memicu query tiap karakter; filter kategori/ownership langsung
//   memicu fetch ulang tanpa debounce.
// - Tidak ada cache lintas komponen — invalidasi/refetch manual lewat
//   `refetch()` (mutasi CRUD di T2-04 memakai cara yang sama).
// ============================================================

import { useEffect, useState } from 'react'
import { listExercises, type ExerciseOwnership } from '@/features/exercises/api'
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

  return useAsync(
    () =>
      listExercises({
        search: searchTertunda.trim() || undefined,
        category: category || undefined,
        ownership,
      }),
    [searchTertunda, category, ownership],
  )
}
