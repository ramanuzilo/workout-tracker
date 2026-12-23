// ============================================================
// EVOLTRA — useExerciseMutations (TECH_SPEC.md §8.4, backlog T2-04)
//
// Membungkus `createExercise` / `updateExercise` / `deleteExercise`
// (§6.3) dengan:
//
// - **loading per aksi** (`creating`/`updating`/`deleting`) — satu
//   aksi tidak boleh menyalakan spinner aksi lain (§8.4).
// - **invalidasi daftar**: setelah mutasi SUKSES,
//   `invalidateExerciseList()` memicu refetch di semua
//   `useExercises` yang hidup (acceptance T2-04); kegagalan tidak
//   memicu refetch karena data tidak berubah.
// - **error tersimpan** (`error`) untuk banner halaman (mis. gagal
//   menghapus, UI_UX §6.12 state) DAN **dilempar ulang** agar caller
//   bisa menampilkan error inline di form (O07: duplikat nama tidak
//   menutup form). Caller wajib menangkap rejection.
// ============================================================

import { useState } from 'react'
import {
  createExercise as createExerciseApi,
  deleteExercise as deleteExerciseApi,
  updateExercise as updateExerciseApi,
} from '@/features/exercises/api'
import { invalidateExerciseList } from '@/features/exercises/invalidation'
import { track } from '@/lib/analytics'
import { AppError, mapSupabaseError } from '@/lib/errors'
import type { Exercise, ExerciseInput } from '@/types/domain'

export interface ExerciseMutations {
  /** Tambah custom exercise; `Promise` menolak dengan `AppError`. */
  createExercise: (input: ExerciseInput) => Promise<Exercise>
  /** Ubah custom exercise; `Promise` menolak dengan `AppError`. */
  updateExercise: (id: string, input: ExerciseInput) => Promise<Exercise>
  /** Hapus custom exercise; `Promise` menolak dengan `AppError`. */
  deleteExercise: (id: string) => Promise<void>
  creating: boolean
  updating: boolean
  deleting: boolean
  /** Error terakhir (null setelah sukses/percobaan baru). */
  error: AppError | null
  /** Bersihkan banner tanpa menunggu percobaan berikutnya. */
  resetError: () => void
}

export function useExerciseMutations(): ExerciseMutations {
  const [creating, setCreating] = useState(false)
  const [updating, setUpdating] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState<AppError | null>(null)

  const jalankan = async <T>(
    setAktif: (aktif: boolean) => void,
    fn: () => Promise<T>,
  ): Promise<T> => {
    setAktif(true)
    setError(null)
    try {
      const hasil = await fn()
      invalidateExerciseList()
      return hasil
    } catch (err) {
      // AppError dari lapis API sudah final (§6.7); error lain dipetakan.
      const appError = err instanceof AppError ? err : mapSupabaseError(err)
      setError(appError)
      throw appError
    } finally {
      setAktif(false)
    }
  }

  return {
    // Analytics (T4-08): event dicatat SETELAH mutasi sukses dan
    // fire-and-forget (TANPA await) — kegagalan insert diabaikan.
    createExercise: async (input) => {
      const hasil = await jalankan(setCreating, () => createExerciseApi(input))
      void track('exercise_created', {
        category: input.category,
        trackingType: input.trackingType,
      })
      return hasil
    },
    updateExercise: async (id, input) => {
      const hasil = await jalankan(setUpdating, () => updateExerciseApi(id, input))
      void track('exercise_updated', {
        category: input.category,
        trackingType: input.trackingType,
      })
      return hasil
    },
    deleteExercise: async (id) => {
      await jalankan(setDeleting, () => deleteExerciseApi(id))
      void track('exercise_deleted')
    },
    creating,
    updating,
    deleting,
    error,
    resetError: () => setError(null),
  }
}

export default useExerciseMutations
