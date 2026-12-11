// ============================================================
// EVOLTRA — Banner (UI_UX_SPEC.md §7.1, §7.7, TECH_SPEC.md §3.1)
//
// Pesan persisten di dalam halaman (bukan toast): kegagalan yang
// butuh tindakan, mis. gagal memuat daftar → **Coba lagi**.
//
// Aturan yang dipegang:
// - kotak di ATAS konten yang gagal, bukan overlay (§7.7)
// - `role="alert"` agar screen reader mengumumkan pesan error
// - aksi (mis. Coba lagi) selalu tersedia — tidak ada dead end
//   (§11.1 #2)
// - warna dari token (--color-danger-soft, dst.), tanpa hardcode
// ============================================================

import type { ReactNode } from 'react'
import { Button } from './Button'

export type BannerVariant = 'error' | 'warning' | 'info'

const VARIANT_CLASSES: Record<BannerVariant, string> = {
  error: 'border-danger/30 bg-danger-soft',
  warning: 'border-warning/30 bg-warning-soft',
  info: 'border-line bg-surface',
}

export interface BannerAction {
  label: string
  onClick: () => void
  /** Tombol menampilkan spinner (§11.9) — label tetap terlihat. */
  loading?: boolean
}

export interface BannerProps {
  variant?: BannerVariant
  /** Pesan ramah; jangan pernah menyertakan kode error mentah (§11.5). */
  children: ReactNode
  /** Aksi lanjutan di kanan/bawah pesan, mis. **Coba lagi**. */
  action?: BannerAction
}

export function Banner({ variant = 'error', children, action }: BannerProps) {
  return (
    <div
      role="alert"
      className={[
        'flex flex-col gap-2 rounded-control border px-3 py-2 sm:flex-row sm:items-center sm:justify-between',
        VARIANT_CLASSES[variant],
      ].join(' ')}
    >
      <div className="min-w-0 text-sm text-ink">{children}</div>

      {action && (
        <div className="shrink-0">
          <Button
            variant="secondary"
            size="sm"
            loading={action.loading ?? false}
            onClick={action.onClick}
          >
            {action.label}
          </Button>
        </div>
      )}
    </div>
  )
}

export default Banner
