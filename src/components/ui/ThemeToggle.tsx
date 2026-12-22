// ============================================================
// EVOLTRA — ThemeToggle (TECH_SPEC.md §9.7, UI_UX_SPEC.md §2.8,
// §6.9 P08; backlog T4-02)
//
// Segmented control tiga opsi — **Tema tampilan**:
// - `role="radiogroup"` berlabel teks visible (aria-labelledby) +
//   deskripsi "Berlaku di perangkat ini" (§6.9 wireframe)
// - pola identik segmented AuthPage/Dashboard/Progress: button
//   `role="radio"` + `aria-checked` + roving `tabIndex` + panah
//   (Home/End tidak wajib — pola app §12.3)
// - klik/keyboard → `setMode` LANGSUNG: terapkan + simpan
//   (`workout-theme:v1`), tanpa tombol simpan (§6.9)
// - segmen aktif ditandai bentuk/teks BUKAN warna saja (§2.8):
//   `bg-surface` + `shadow-sm` (elevasi) — sama dengan segmented
//   lain agar konsisten
// - target sentuh `min-h-touch` (44 px) & ukuran TIDAK berubah
//   antar tema (§2.8) — kelas tidak bergantung `resolvedTheme`
//
// Pemakaian di kartu **Tampilan** ProfilePage = task T4-03.
// ============================================================

import { useId, useRef, type KeyboardEvent } from 'react'
import { useTheme, type ModeTema } from '@/components/layout/ThemeProvider'

const OPSI: { nilai: ModeTema; label: string }[] = [
  { nilai: 'light', label: 'Terang' },
  { nilai: 'dark', label: 'Gelap' },
  { nilai: 'system', label: 'Ikuti sistem' },
]

/** Segmen aktif = surface + shadow — pola AuthPage §6.1 / Dashboard §6.2. */
function kelasSegmen(aktif: boolean): string {
  return [
    'min-h-touch rounded-control px-3 text-sm font-medium transition-colors',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset',
    aktif ? 'bg-surface text-ink shadow-sm' : 'text-ink-muted hover:text-ink',
  ].join(' ')
}

export function ThemeToggle() {
  const { mode, setMode } = useTheme()
  const idLabel = useId()
  const idDeskripsi = useId()
  const refSegmen = useRef<Array<HTMLButtonElement | null>>([])

  // Panah memilih mode, memutar ujung, dan memindahkan fokus —
  // pola radiogroup AuthPage/Dashboard/Progress.
  function padaPanah(event: KeyboardEvent<HTMLButtonElement>, indeks: number) {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return
    event.preventDefault()
    const maju = event.key === 'ArrowRight' || event.key === 'ArrowDown'
    const target = (indeks + (maju ? 1 : OPSI.length - 1)) % OPSI.length
    setMode(OPSI[target].nilai)
    refSegmen.current[target]?.focus()
  }

  return (
    <div className="space-y-2">
      <span id={idLabel} className="block text-sm font-medium text-ink">
        Tema tampilan
      </span>

      <div
        role="radiogroup"
        aria-labelledby={idLabel}
        aria-describedby={idDeskripsi}
        className="inline-flex gap-1 rounded-control border border-line bg-bg p-1"
      >
        {OPSI.map((o, i) => {
          const aktif = mode === o.nilai
          return (
            <button
              key={o.nilai}
              type="button"
              role="radio"
              aria-checked={aktif}
              tabIndex={aktif ? 0 : -1}
              ref={(el) => {
                refSegmen.current[i] = el
              }}
              onClick={() => setMode(o.nilai)}
              onKeyDown={(e) => padaPanah(e, i)}
              className={kelasSegmen(aktif)}
            >
              {o.label}
            </button>
          )
        })}
      </div>

      <p id={idDeskripsi} className="text-xs text-ink-muted">
        Berlaku di perangkat ini
      </p>
    </div>
  )
}

export default ThemeToggle
