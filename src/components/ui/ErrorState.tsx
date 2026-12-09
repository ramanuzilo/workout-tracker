// ============================================================
// EVOLTRA — Error state (UI_UX_SPEC.md §11.5 katalog error,
// §11.1 prinsip #2, TECH_SPEC.md §9.4)
//
// Aturan yang dipegang:
// - PESAN RAMAH dari caller (biasanya AppError.userMessage);
//   komponen ini tidak pernah menampilkan kode SQL/HTTP/stack
//   trace (§11.5)
// - SETIAP ERROR PUNYA JALAN KELUAR (§11.1 #2): bila caller tidak
//   memberi aksi, tombol "Muat ulang" selalu dirender
// - Error → loading (retry): tombol berubah jadi loading, bukan
//   menghilang (§11.9)
// ============================================================

import type { ReactNode } from 'react'
import { Button } from './Button'

export interface ErrorStateProps {
  /** Judul default "Gagal memuat data" (§11.5). */
  title?: string
  /** Pesan ramah untuk pengguna — sumbernya AppError.userMessage. */
  message: string
  /** Aksi utama "Coba lagi" (§11.5). */
  onRetry?: () => void
  retryLabel?: string
  /** true = tombol menampilkan spinner (§11.9), tetap terlihat. */
  retrying?: boolean
  /** Aksi kedua, mis. "Kembali ke History" (§11.5). */
  action?: { label: string; onClick: () => void }
  /** Aksi tambahan lain (opsional). */
  children?: ReactNode
}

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
    <path d="M12 3 1.5 21h21L12 3z" />
    <path d="M12 10v5" />
    <path d="M12 18.5v.01" />
  </svg>
)

export function ErrorState({
  title = 'Gagal memuat data',
  message,
  onRetry,
  retryLabel = 'Coba lagi',
  retrying = false,
  action,
  children,
}: ErrorStateProps) {
  const hasRetry = typeof onRetry === 'function'
  const hasAction = Boolean(action)

  // Jalan keluar terakhir: selalu ada (§11.1 #2).
  const reload = () => {
    window.location.reload()
  }

  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center rounded-card border border-line bg-danger-soft px-4 py-8 text-center"
    >
      <span aria-hidden="true" className="mb-3 text-danger">
        {DEFAULT_ICON}
      </span>

      <h2 className="text-base font-semibold text-ink">{title}</h2>
      <p className="mt-1 max-w-sm text-sm text-ink-muted">{message}</p>

      <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:justify-center">
        {hasRetry && (
          <Button
            variant="primary"
            size="lg"
            loading={retrying}
            onClick={onRetry}
            className="w-full sm:w-auto"
          >
            {retryLabel}
          </Button>
        )}

        {action && (
          <Button
            variant={hasRetry ? 'secondary' : 'primary'}
            size="lg"
            onClick={action.onClick}
            className="w-full sm:w-auto"
          >
            {action.label}
          </Button>
        )}

        {!hasRetry && !hasAction && (
          <Button variant="primary" size="lg" onClick={reload} className="w-full sm:w-auto">
            Muat ulang
          </Button>
        )}
      </div>

      {children && <div className="mt-3">{children}</div>}
    </div>
  )
}
