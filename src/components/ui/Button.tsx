// ============================================================
// EVOLTRA — Button system (UI_UX_SPEC.md §7.2)
//
// Varian warna: primary, secondary, ghost, danger. Varian "Icon"
// (satu baris di tabel §7.2) diwujudkan sebagai prop `iconOnly`
// pada Button dan komponen `IconButton` — bentuknya persegi
// 44×44 dengan `aria-label` wajib, sedangkan warnanya tetap
// mengikuti prop `variant`.
//
// Aturan §7.2 yang dipegang:
// - tinggi minimum 44 px (token min-h-touch); primary 48 px di
//   mobile lewat size="lg" (min-h-12 → sm:min-h-touch)
// - loading mempertahankan lebar: konten lama tetap ada dengan
//   opacity-0, spinner ditumpuk di atasnya
// - disabled opacity 50%
// - ikon di KIRI label, jarak 8 px (gap-2)
// - focus-visible ring 2 px (ringColor DEFAULT = --color-focus)
// ============================================================

import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react'

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger'
export type ButtonSize = 'sm' | 'md' | 'lg'

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  // Filled primary + teks on-primary (§7.2).
  primary: 'bg-primary text-on-primary hover:bg-primary-hover active:opacity-90',
  // Outline, teks --color-text (§7.2).
  secondary: 'border border-line bg-surface text-ink hover:bg-bg active:bg-primary-soft',
  // Tanpa border, teks primary (§7.2).
  ghost: 'text-primary hover:bg-primary-soft active:bg-primary-soft',
  // Filled danger (§7.2) — hanya untuk aksi destruktif.
  danger: 'bg-danger text-on-danger hover:opacity-90 active:opacity-80',
}

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'min-h-touch px-3 text-sm',
  md: 'min-h-touch px-4 text-sm',
  // Primary di mobile 48 px (§7.2), kembali 44 px di desktop.
  lg: 'min-h-12 px-5 text-base sm:min-h-touch',
}

const BASE_CLASSES = [
  'relative inline-flex select-none items-center justify-center gap-2',
  'rounded-control font-medium transition-colors',
  // focus-visible ring; warna ring & offset diambil dari token
  // (ringColor/ringOffsetColor DEFAULT di tailwind.config.ts).
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2',
  'disabled:pointer-events-none disabled:opacity-50',
].join(' ')

function Spinner({ className }: { className?: string }) {
  return (
    <span className={className} aria-hidden="true">
      <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none">
        <circle
          cx="12"
          cy="12"
          r="10"
          stroke="currentColor"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeDasharray="18 44"
          className="opacity-75"
        />
      </svg>
    </span>
  )
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
  /** Menampilkan spinner di atas label dan memblokir klik (§7.2). */
  loading?: boolean
  /** Ikon di kiri label, jarak 8 px (§7.2). */
  icon?: ReactNode
  /** Varian "Icon": hanya ikon, wajib mengisi `aria-label` (§7.2). */
  iconOnly?: boolean
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = 'primary',
    size = 'md',
    loading = false,
    icon,
    iconOnly = false,
    className,
    children,
    onClick,
    type = 'button',
    ...rest
  },
  ref,
) {
  const shape = iconOnly ? 'min-h-touch min-w-touch px-0' : SIZE_CLASSES[size]

  return (
    <button
      ref={ref}
      type={type}
      {...rest}
      className={[BASE_CLASSES, VARIANT_CLASSES[variant], shape, className]
        .filter(Boolean)
        .join(' ')}
      aria-busy={loading || undefined}
      aria-disabled={loading || undefined}
      onClick={
        loading
          ? (event) => {
              // Loading tetap fokusable (aria-disabled) agar fokus tidak
              // lempar ke body, jadi klik harus ditahan di sini.
              event.preventDefault()
              event.stopPropagation()
            }
          : onClick
      }
    >
      {/* opacity-0, bukan unmount: lebar tombol tidak boleh berubah. */}
      <span className={loading ? 'flex items-center gap-2 opacity-0' : 'flex items-center gap-2'}>
        {icon}
        {children}
      </span>
      {loading && <Spinner className="absolute inset-0 flex items-center justify-center" />}
    </button>
  )
})

export interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  /** Jadi `aria-label` — varian Icon tidak punya teks (§7.2). */
  label: string
  icon: ReactNode
  variant?: ButtonVariant
  loading?: boolean
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { label, icon, variant = 'ghost', loading = false, className, type = 'button', ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      {...rest}
      aria-label={label}
      aria-busy={loading || undefined}
      className={[
        BASE_CLASSES,
        VARIANT_CLASSES[variant],
        'min-h-touch min-w-touch px-0',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {loading ? <Spinner /> : icon}
    </button>
  )
})
