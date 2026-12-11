// ============================================================
// EVOLTRA — hook useAsync (TECH_SPEC.md §8.4)
//
// Semua hook data (useExercises, useSession, useHistory, ...)
// mengembalikan AsyncState ini; halaman yang menangani loading
// (skeleton), error (ErrorState + retry), dan empty (EmptyState).
// ============================================================

import { useCallback, useEffect, useState } from 'react'
import { AppError, mapSupabaseError } from '@/lib/errors'

export interface AsyncState<T> {
  data: T | null
  loading: boolean
  error: AppError | null
  refetch: () => void
}

interface InternalState<T> {
  data: T | null
  loading: boolean
  error: AppError | null
}

/**
 * Menjalankan `fn` dan melacak statusnya.
 *
 * @param fn    fungsi yang mengembalikan promise; dipanggil ulang saat
 *              `deps` berubah atau `refetch()` dipanggil.
 * @param deps  daftar dependensi — satu-satunya pemicu fetch ulang selain
 *              `refetch`. Sengaja bukan identitas `fn`, karena `fn` biasanya
 *              dibuat baru tiap render dan akan menyebabkan infinite loop.
 */
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[]): AsyncState<T> {
  const [tick, setTick] = useState(0)
  const [state, setState] = useState<InternalState<T>>({
    data: null,
    loading: true,
    error: null,
  })

  useEffect(() => {
    // Flag `ignore`: efek yang sudah dibatalkan (unmount, atau `deps`
    // berubah sehingga efek baru menggantikannya) tidak boleh menulis
    // state lagi. Tanpa ini hasil lama bisa menimpa hasil baru.
    let ignore = false

    // Tandai loading tanpa membuang data yang sudah terisi, agar refetch
    // tidak berkedip ke kosong. Bila tidak ada perubahan, kembalikan state
    // yang sama supaya tidak memicu render tambahan.
    setState((prev) =>
      prev.loading && prev.error === null
        ? prev
        : { ...prev, loading: true, error: null },
    )

    const run = async (): Promise<void> => {
      try {
        const data = await fn()
        if (!ignore) {
          setState({ data, loading: false, error: null })
        }
      } catch (err) {
        if (!ignore) {
          // `AppError` dari lapis API (§6.3) sudah final — pesan & kode
          // dipertahankan apa adanya. Error lain dipetakan ke AppError,
          // sehingga tipe `error` di AsyncState selalu AppError | null.
          setState((prev) => ({
            ...prev,
            loading: false,
            error: err instanceof AppError ? err : mapSupabaseError(err),
          }))
        }
      }
    }

    void run()

    return () => {
      ignore = true
    }
    // `fn` tidak dimasukkan ke deps dengan sengaja — lihat docblock.
  }, [...deps, tick])

  const refetch = useCallback(() => setTick((t) => t + 1), [])

  return { ...state, refetch }
}
