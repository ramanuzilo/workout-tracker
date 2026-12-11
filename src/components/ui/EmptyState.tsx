// ============================================================
// EVOLTRA — Empty state (UI_UX_SPEC.md §7.7 anatomi, §11.4,
// TECH_SPEC.md §9.4)
//
// Anatomi §7.7: ikon garis kecil + judul singkat + satu kalimat
// penjelasan + CTA opsional.
//
// Aturan yang dipegang:
// - judul menyebut keadaan, bukan menyalahkan pengguna (§7.7)
// - penjelasan menyebut langkah berikutnya (§7.7)
// - tidak ada ilustrasi besar yang mendorong CTA keluar layar (§11.4)
// - CTA boleh primary meski ada aksi tengah Workout (§11.4)
// ============================================================

import type { ReactNode } from 'react'
import { Button } from './Button'

export interface EmptyStateAction {
  label: string
  onClick: () => void
  /**
   * CTA tampil nonaktif (mis. tombol yang fungsinya belum tersedia).
   * Wajib disertai `describedBy` agar pengguna screen reader tahu alasannya.
   */
  disabled?: boolean
  /** id elemen penjelas (biasanya teks helper) untuk aria-describedby. */
  describedBy?: string
}

export interface EmptyStateProps {
  /** Menyebut keadaan ("Belum ada workout"), bukan menyalahkan. */
  title: string
  /** Satu kalimat penjelasan + langkah berikutnya (opsional). */
  description?: string
  /** Ikon garis kecil; default ikon kotak kosong. */
  icon?: ReactNode
  /** CTA sesuai konteks (§11.4); kosong bila memang tidak ada aksi. */
  action?: EmptyStateAction
  /** Aksi tambahan (mis. tautan sekunder) di bawah CTA utama. */
  children?: ReactNode
}

// Ikon garis kecil — mengikuti token via currentColor.
const DEFAULT_ICON = (
  <svg
    aria-hidden="true"
    className="h-10 w-10"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M3 7h18v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z" />
    <path d="M3 7l2-3h14l2 3" />
    <path d="M9 12h6" />
  </svg>
)

export function EmptyState({
  title,
  description,
  icon,
  action,
  children,
}: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center rounded-card border border-dashed border-line bg-surface px-4 py-8 text-center">
      <span aria-hidden="true" className="mb-3 text-ink-muted">
        {icon ?? DEFAULT_ICON}
      </span>

      <h2 className="text-base font-semibold text-ink">{title}</h2>

      {description && (
        <p className="mt-1 max-w-sm text-sm text-ink-muted">{description}</p>
      )}

      {action && (
        <div className="mt-4">
          <Button
            variant="primary"
            size="lg"
            onClick={action.onClick}
            disabled={action.disabled}
            aria-describedby={action.describedBy}
          >
            {action.label}
          </Button>
        </div>
      )}

      {children && <div className="mt-3">{children}</div>}
    </div>
  )
}
