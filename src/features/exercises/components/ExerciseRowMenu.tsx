// ============================================================
// EVOLTRA — menu aksi baris exercise (UI_UX_SPEC.md §6.12 "Menu ⋯",
// "Hapus — O08", backlog T2-06)
//
// Hanya dirender untuk custom exercise; built-in tidak pernah
// mendapat menu (§6.12: jelaskan via badge/helper, bukan tombol
// yang gagal). Isi menu: **Edit** + **Hapus**.
//
// Perilaku menu (§7.6 untuk overlay kecil):
// - trigger `aria-haspopup="menu"` + `aria-expanded`
// - item difokus saat terbuka; Esc/klik di luar menutup dan
//   mengembalikan fokus ke trigger (bukan ke body)
// - item diklik → aksi berjalan, menu menutup
//
// Hapus (O08):
// - saat menu dibuka, status pemakaian diperiksa dulu
//   (`isExerciseUsed`); hasil = status `memeriksa → ya/tidak`
// - masih dipakai → item Hapus `aria-disabled` + helper
//   "Tidak dapat dihapus karena sudah dipakai di workout."
//   (jangan menawarkan hapus yang pasti gagal, §6.12)
// - pemeriksaan gagal → item dibiarkan aktif; API tetap penjaga
//   terakhir (`23503` → banner ramah di halaman)
// ============================================================

import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { IconButton } from '@/components/ui/Button'
import { isExerciseUsed } from '@/features/exercises/api'
import type { Exercise } from '@/types/domain'

const IKON_MENU = (
  <svg aria-hidden="true" className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor">
    <circle cx="5" cy="12" r="2" />
    <circle cx="12" cy="12" r="2" />
    <circle cx="19" cy="12" r="2" />
  </svg>
)

const ITEM_CLASSES = [
  'flex min-h-touch w-full items-center px-3 text-left text-sm text-ink transition-colors',
  'hover:bg-primary-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-offset-0',
].join(' ')

const ITEM_MATI_CLASSES = [
  'flex min-h-touch w-full cursor-not-allowed items-center px-3 text-left text-sm text-ink-muted',
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-offset-0',
].join(' ')

/** Helper O08 (§6.12) — hanya tampil bila exercise sudah dipakai. */
const HELPER_TERPAKAI = 'Tidak dapat dihapus karena sudah dipakai di workout.'

/** Status pemakaian; `memeriksa` menahan item Hapus sampai jelas. */
type StatusDipakai = 'memeriksa' | 'ya' | 'tidak'

export interface ExerciseRowMenuProps {
  exercise: Exercise
  onEdit: () => void
  /** Memicu konfirmasi hapus O08 (dipanggil hanya bila belum dipakai). */
  onHapus: () => void
}

export function ExerciseRowMenu({ exercise, onEdit, onHapus }: ExerciseRowMenuProps) {
  const [buka, setBuka] = useState(false)
  const [status, setStatus] = useState<StatusDipakai>('memeriksa')
  const triggerRef = useRef<HTMLButtonElement>(null)
  const popupRef = useRef<HTMLDivElement>(null)
  const menuId = useId()
  const helperId = useId()
  const label = `Aksi ${exercise.name}`

  /** Tutup menu; opsi mengembalikan fokus ke trigger (default). */
  const tutup = useCallback((kembalikanFokus = true) => {
    setBuka(false)
    if (kembalikanFokus) triggerRef.current?.focus()
  }, [])

  // Saat terbuka: fokus ke item pertama (§7.6 — jangan sampai di body).
  useEffect(() => {
    if (!buka) return
    const item = popupRef.current?.querySelector<HTMLElement>('[role="menuitem"]')
    item?.focus()
  }, [buka])

  // Cek pemakaian setiap kali menu dibuka — selalu segar (status
  // bisa berubah karena workout baru). Gagal cek → `tidak`: API
  // tetap penjaga terakhir lewat `23503` (§6.12 O08).
  useEffect(() => {
    if (!buka) {
      setStatus('memeriksa')
      return
    }
    let batal = false
    setStatus('memeriksa')
    isExerciseUsed(exercise.id)
      .then((hasil) => {
        if (!batal) setStatus(hasil ? 'ya' : 'tidak')
      })
      .catch(() => {
        if (!batal) setStatus('tidak')
      })
    return () => {
      batal = true
    }
  }, [buka, exercise.id])

  // Esc menutup + kembali ke trigger; klik di luar menutup tanpa
  // merusak fokus target yang diklik.
  useEffect(() => {
    if (!buka) return

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      tutup()
    }
    const onPointerDown = (event: Event) => {
      const target = event.target as Node
      if (popupRef.current?.contains(target)) return
      if (triggerRef.current?.contains(target)) return
      tutup(false)
    }

    document.addEventListener('keydown', onKeyDown)
    document.addEventListener('mousedown', onPointerDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.removeEventListener('mousedown', onPointerDown)
    }
  }, [buka, tutup])

  // `aria-disabled` (bukan `disabled` native) agar item tetap
  // fokusable dan screen reader masih membaca penyebabnya.
  const hapusMati = status !== 'tidak'
  const terpakai = status === 'ya'

  return (
    <div className="relative">
      <IconButton
        ref={triggerRef}
        label={label}
        icon={IKON_MENU}
        aria-haspopup="menu"
        aria-expanded={buka}
        aria-controls={buka ? menuId : undefined}
        onClick={() => setBuka((nilai) => !nilai)}
      />

      {buka && (
        <div
          ref={popupRef}
          className="absolute right-0 top-full z-20 mt-1 min-w-44 overflow-hidden rounded-control border border-line bg-surface-raised shadow-raised"
        >
          <div id={menuId} role="menu" aria-label={label}>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                tutup()
                onEdit()
              }}
              className={ITEM_CLASSES}
            >
              Edit
            </button>
            <button
              type="button"
              role="menuitem"
              aria-disabled={hapusMati || undefined}
              aria-describedby={terpakai ? helperId : undefined}
              onClick={() => {
                if (hapusMati) return
                tutup()
                onHapus()
              }}
              className={hapusMati ? ITEM_MATI_CLASSES : ITEM_CLASSES}
            >
              Hapus
            </button>
          </div>

          {/* Helper O08: di luar role=menu agar struktur ARIA tetap
              bersih; tetap terhubung via aria-describedby. */}
          {terpakai && (
            <p id={helperId} className="border-t border-line px-3 py-2 text-xs text-ink-muted">
              {HELPER_TERPAKAI}
            </p>
          )}
        </div>
      )}
    </div>
  )
}

export default ExerciseRowMenu
