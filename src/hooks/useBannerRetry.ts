// ============================================================
// EVOLTRA — useBannerRetry (UI_UX_SPEC.md §11.9 transisi state,
// §11.5 katalog error, backlog T3-08)
//
// `useAsync` menghapus error BEGITU refetch dimulai (state kembali
// `loading`), sehingga banner "Coba lagi" langsung hilang begitu
// tombol ditekan — §11.9: "Error → loading (retry): tombol berubah
// menjadi loading, bukan menghilang."
//
// Hook ini menahan PESAN error terakhir selama retry berjalan:
// - `error` = error segar dari `state.error`, ATAU pesan terakhir
//   bila sedang `loading` (retry sedang berjalan) → banner tetap
//   tampil dan tombol diberi `loading`
// - pesan lama DIBUANG saat: (1) konteks fetch berubah (filter/
//   periode/exercise) — pesan lama tidak berlaku untuk data baru;
//   (2) retry selesai SUKSES; (3) gagal ulang → pesan BARU dari
//   `state.error` menggantikan pesan lama
// - `retry` memanggil `state.refetch`
//
// Konteks dikirim sebagai primitif (string/number) agar perbandingan
// `Object.is` stabil — pola dependensi yang sama dengan `useAsync`.
//
// Dipakai HistoryPage, DashboardPage, dan ProgressPage (T3-08).
// ============================================================

import { useEffect, useState } from 'react'
import type { AppError } from '@/lib/errors'
import type { AsyncState } from './useAsync'

export interface TampilanBanner {
  /** Error yang layak ditampilkan — bertahan selama retry (§11.9). */
  error: AppError | null
  /** Panggil saat tombol **Coba lagi** ditekan. */
  retry: () => void
  /** true selama retry berjalan → beri `loading` pada tombol aksi. */
  loading: boolean
}

/**
 * Error tampil selama retry, dan gugur saat konteks berubah.
 *
 * @param state   AsyncState sumber (error/loading/refetch).
 * @param konteks penanda konteks fetch (primitif); berubah → pesan
 *                retry lama langsung tidak ditampilkan.
 */
export function useBannerRetry(
  state: Pick<AsyncState<unknown>, 'error' | 'loading' | 'refetch'>,
  konteks: unknown = null,
): TampilanBanner {
  const [terakhir, setTerakhir] = useState<AppError | null>(null)

  // Konteks fetch berganti (filter/periode/exercise) → pesan retry
  // lama tidak berlaku untuk data konteks baru. Efek ini berjalan pada
  // render pertama setelah konteks berubah, SEBELUM `state.error`
  // sempat berubah — dan efek penyimpan di bawah tidak akan
  // mengembalikannya karena objek errornya tidak berubah (deps
  // `[state.error]` tidak ikut berputar).
  useEffect(() => {
    setTerakhir(null)
  }, [konteks])

  // Error BARU diterima → simpan sebagai cadangan untuk retry
  // berikutnya (refetch menghapus `state.error` dari state).
  useEffect(() => {
    if (state.error) setTerakhir(state.error)
  }, [state.error])

  // Selesai TANPA error (retry sukses) → buang pesan cadangan.
  // Gagal ulang tidak masuk sini (`state.error` terisi) — pesan
  // terbaru yang menang.
  useEffect(() => {
    if (!state.loading && !state.error) setTerakhir(null)
  }, [state.loading, state.error])

  return {
    error: state.error ?? (state.loading && terakhir !== null ? terakhir : null),
    retry: state.refetch,
    loading: state.loading && terakhir !== null,
  }
}

export default useBannerRetry
