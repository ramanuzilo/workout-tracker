// ============================================================
// EVOLTRA — menu aksi baris exercise (UI_UX_SPEC.md §6.12 "Menu ⋯")
//
// Hanya dirender untuk custom exercise; built-in tidak pernah
// mendapat menu (§6.12: jelaskan via badge/helper, bukan tombol
// yang gagal). Isi menu saat T2-05 baru **Edit**; item **Hapus**
// menyusul di T2-06 (O08).
//
// Perilaku menu (§7.6 untuk overlay kecil):
// - trigger `aria-haspopup="menu"` + `aria-expanded`
// - item difokus saat terbuka; Esc/klik di luar menutup dan
//   mengembalikan fokus ke trigger (bukan ke body)
// - item diklik → aksi berjalan, menu menutup
// ============================================================

import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { IconButton } from '@/components/ui/Button'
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

export interface ExerciseRowMenuProps {
  exercise: Exercise
  onEdit: () => void
}

export function ExerciseRowMenu({ exercise, onEdit }: ExerciseRowMenuProps) {
  const [buka, setBuka] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const menuId = useId()
  const label = `Aksi ${exercise.name}`

  /** Tutup menu; opsi mengembalikan fokus ke trigger (default). */
  const tutup = useCallback((kembalikanFokus = true) => {
    setBuka(false)
    if (kembalikanFokus) triggerRef.current?.focus()
  }, [])

  // Saat terbuka: fokus ke item pertama (§7.6 — jangan sampai di body).
  useEffect(() => {
    if (!buka) return
    const item = menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]')
    item?.focus()
  }, [buka])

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
      if (menuRef.current?.contains(target)) return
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
          ref={menuRef}
          id={menuId}
          role="menu"
          aria-label={label}
          className="absolute right-0 top-full z-20 mt-1 min-w-36 overflow-hidden rounded-control border border-line bg-surface-raised shadow-raised"
        >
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
        </div>
      )}
    </div>
  )
}

export default ExerciseRowMenu
