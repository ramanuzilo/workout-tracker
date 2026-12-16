// ============================================================
// EVOLTRA — unsaved guard (TECH_SPEC.md §8.7#8, §8.9 "Guard
// perubahan belum disimpan", backlog T2-15)
//
// Dipicu (§8.9): menekan tombol kembali, memilih item navigasi,
// menutup/menyegarkan tab. Perilaku:
// - Bandingkan state form dengan baseline → bila tidak ada
//   perubahan, navigasi langsung (tanpa dialog).
// - Bila ada perubahan → dialog **O05** (copy §6.11): "Tetap di
//   sini" (default aman, Esc/Batal) mempertahankan input;
//   "Buang perubahan" menghapus draft (via `onBuang`) lalu
//   melanjutkan aksi keluar yang tertunda.
//
// Cakupan T2-15 + T2-16: O05 dengan dua aksi "Tetap di sini" /
// "Buang perubahan"; **Simpan** (copy §6.11) ditambahkan setelah
// alur save tersedia — pemanggil mengisi `onSimpan`, dialog menutup
// lalu menjalankannya; bila validasi gagal, error tampil di form
// (bukan di dialog).
//
// Tab ditutup/disegarkan ditangani `beforeunload` dengan dialog
// bawaan browser (§6.11: "beforeunload (browser memakai dialog
// bawaannya)").
//
// Catatan implementasi: App memakai `HashRouter` (component API),
// yang TIDAK menyediakan `useBlocker` React Router (hanya data
// router). Karena itu route blocker diwujudkan pada jalur yang
// dikontrol aplikasi — tombol kembali header editor dan fallback
// tautan keluar ExercisePicker — bukan membatalkan `popstate`
// tombol back browser (akan ditinjau bila bermigrasi ke
// `createHashRouter`).
// ============================================================

import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'

export interface UnsavedGuardOptions {
  /** True bila draft ≠ baseline — "ada perubahan belum disimpan" (§8.9). */
  adaPerubahan: boolean
  /** Dipanggil saat pengguna memilih **Buang perubahan** — hapus draft (§8.9). */
  onBuang: () => void
  /**
   * Aksi **Simpan** pada O05 (§6.11): dialog menutup dulu, lalu
   * alur simpan dijalankan; bila validasi gagal, error ditampilkan
   * di form (bukan di dialog). Opsional — tanpa ini, O05 hanya
   * dua aksi.
   */
  onSimpan?: () => void
}

export interface UnsavedGuard {
  /**
   * Minta menjalankan aksi keluar. Tanpa perubahan → langsung
   * dijalankan; ada perubahan → buka O05, aksi tertunda sampai
   * konfirmasi.
   */
  minta: (lakukan: () => void) => void
  /** Dialog O05 untuk dirender di halaman (`null` bila tertutup). */
  dialog: ReactNode
}

export function useUnsavedGuard({
  adaPerubahan,
  onBuang,
  onSimpan,
}: UnsavedGuardOptions): UnsavedGuard {
  const [terbuka, setTerbuka] = useState(false)
  const [aksiTertunda, setAksiTertunda] = useState<(() => void) | null>(null)

  // §8.7#8 / §8.9: tutup atau segarkan tab → dialog bawaan browser.
  // `preventDefault` + `returnValue` (legacy Chrome) keduanya wajib.
  useEffect(() => {
    if (!adaPerubahan) return undefined
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', handler)
    return () => window.removeEventListener('beforeunload', handler)
  }, [adaPerubahan])

  const minta = useCallback(
    (lakukan: () => void) => {
      if (!adaPerubahan) {
        lakukan()
        return
      }
      setAksiTertunda(() => lakukan)
      setTerbuka(true)
    },
    [adaPerubahan],
  )

  // **Tetap di sini** (default aman, §6.11 O05): tutup dialog;
  // input & draft tidak tersentuh, aksi keluar batal.
  const tetapDiSini = useCallback(() => {
    setAksiTertunda(null)
    setTerbuka(false)
  }, [])

  // **Buang perubahan**: hapus draft dulu, lalu lanjutkan aksi
  // keluar yang tertunda (§8.9). Aksi diambil dari closure lalu
  // state dibersihkan — efek samping tidak boleh di dalam
  // updater state (StrictMode bisa menjalankannya dua kali).
  const buangPerubahan = useCallback(() => {
    const lakukan = aksiTertunda
    onBuang()
    setTerbuka(false)
    setAksiTertunda(null)
    lakukan?.()
  }, [onBuang, aksiTertunda])

  // **Simpan** (§6.11 O05): tutup dialog dulu, lalu jalankan alur
  // simpan. Aksi keluar yang tertunda dibatalkan — pengguna memilih
  // menyimpan, bukan pergi. Bila validasi gagal, error tampil di
  // form (dialog sudah tertutup).
  const simpanDariO05 = useCallback(() => {
    setTerbuka(false)
    setAksiTertunda(null)
    onSimpan?.()
  }, [onSimpan])

  const dialog: ReactNode = terbuka ? (
    <ConfirmDialog
      open
      title="Meninggalkan halaman?"
      message="Anda memiliki perubahan yang belum disimpan."
      confirmLabel="Buang perubahan"
      cancelLabel="Tetap di sini"
      tone="danger"
      onCancel={tetapDiSini}
      onConfirm={buangPerubahan}
      tertiaryAction={onSimpan ? { label: 'Simpan', onClick: simpanDariO05 } : undefined}
    />
  ) : null

  return { minta, dialog }
}

export default useUnsavedGuard
