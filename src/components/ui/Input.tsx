// ============================================================
// EVOLTRA — Form controls (UI_UX_SPEC.md §7.3, TECH_SPEC.md §9.3)
//
// Struktur field §7.3:
//   Label (wajib/opsional)
//   [ Input ]
//   · Helper text (opsional)
//   ⚠ Pesan error (bila ada)
//
// Aturan yang dipegang:
// - label selalu terlihat di atas field, bukan placeholder
// - field opsional ditandai "(opsional)"; tanpa penanda = wajib
// - helper disembunyikan saat error (maks. satu pesan per field)
// - error: warna danger, ikon kecil, role="alert", aria-describedby
// - input w-full + box-border, anti-overflow 360 px (§9.2)
// - text-base (16 px) agar iOS tidak zoom otomatis
// - `suffix` menaruh elemen (mis. tombol lihat password) di dalam
//   kotak kanan; tingginya mengikuti input sehingga tetap ≥ 44 px
//
// Atribut per jenis field (§9.3: inputMode, pattern, maxLength,
// autoComplete, type="date", ...) menjadi tanggung jawab call site —
// komponen ini meneruskan semua prop ke elemen input/textarea.
// ============================================================

import {
  forwardRef,
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type TextareaHTMLAttributes,
} from 'react'

const FIELD_CLASSES = [
  'box-border w-full min-h-touch rounded-control border border-line bg-surface px-3 py-2',
  'text-base text-ink placeholder:text-ink-muted',
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2',
  'disabled:cursor-not-allowed disabled:opacity-50',
  // Arbitrary variant: Tailwind 3.4 tidak punya bawaan `aria-invalid:`.
  'aria-[invalid=true]:border-danger',
].join(' ')

interface FieldWrapperProps {
  id: string
  label: string
  optional?: boolean
  required?: boolean
  helper?: string
  error?: string
  helperId: string
  errorId: string
  children: ReactNode
}

function FieldWrapper({
  id,
  label,
  optional,
  required,
  helper,
  error,
  helperId,
  errorId,
  children,
}: FieldWrapperProps) {
  const showError = Boolean(error)
  const showHelper = Boolean(helper) && !showError

  return (
    <div className="min-w-0">
      <label htmlFor={id} className="block text-sm font-medium text-ink">
        {label}
        {required && (
          <span aria-hidden="true" className="ml-0.5 text-danger">
            *
          </span>
        )}
        {optional && <span className="ml-1 font-normal text-ink-muted">(opsional)</span>}
      </label>

      <div className="mt-1.5">{children}</div>

      {showHelper && (
        <p id={helperId} className="mt-1 text-sm text-ink-muted">
          {helper}
        </p>
      )}

      {showError && (
        <p
          id={errorId}
          role="alert"
          className="mt-1 flex items-start gap-1 text-sm text-danger"
        >
          <svg
            aria-hidden="true"
            className="mt-0.5 h-3.5 w-3.5 shrink-0"
            viewBox="0 0 24 24"
            fill="currentColor"
          >
            <path d="M12 2 1 21h22L12 2zm1 14h-2v2h2v-2zm0-7h-2v5h2V9z" />
          </svg>
          <span className="min-w-0 break-words">{error}</span>
        </p>
      )}
    </div>
  )
}

/** Menghitung aria-describedby: error bila ada, jika tidak helper. */
function describedBy(helperId: string, errorId: string, hasHelper: boolean, hasError: boolean) {
  const ids = [hasError ? errorId : null, hasHelper && !hasError ? helperId : null].filter(
    Boolean,
  )
  return ids.length > 0 ? ids.join(' ') : undefined
}

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  /** Label wajib — selalu tampil di atas field (§7.3). */
  label: string
  /** Menandai field opsional dengan "(opsional)" (§7.3). */
  optional?: boolean
  helper?: string
  error?: string
  /**
   * Elemen di ujung kanan input (di dalam kotak), mis. tombol lihat/
   * sembunyikan password. Tinggi mengikuti tinggi input sehingga target
   * sentuh ikut minimal 44 px; input otomatis diberi padding kanan.
   */
  suffix?: ReactNode
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, optional, helper, error, id, className, required, suffix, ...rest },
  ref,
) {
  const autoId = useId()
  const inputId = id ?? autoId
  const helperId = `${inputId}-helper`
  const errorId = `${inputId}-error`
  const hasError = Boolean(error)
  const hasHelper = Boolean(helper)

  const isiInput = (
    <input
      ref={ref}
      id={inputId}
      required={required}
      aria-invalid={hasError || undefined}
      aria-describedby={describedBy(helperId, errorId, hasHelper, hasError)}
      className={[FIELD_CLASSES, suffix ? 'pr-12' : '', className].filter(Boolean).join(' ')}
      {...rest}
    />
  )

  return (
    <FieldWrapper
      id={inputId}
      label={label}
      optional={optional}
      required={required}
      helper={helper}
      error={error}
      helperId={helperId}
      errorId={errorId}
    >
      {suffix ? (
        <div className="relative">
          {isiInput}
          <span className="absolute inset-y-0 right-0 flex w-11 items-center justify-center">
            {suffix}
          </span>
        </div>
      ) : (
        isiInput
      )}
    </FieldWrapper>
  )
})

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label: string
  optional?: boolean
  helper?: string
  error?: string
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { label, optional, helper, error, id, className, required, ...rest },
  ref,
) {
  const autoId = useId()
  const fieldId = id ?? autoId
  const helperId = `${fieldId}-helper`
  const errorId = `${fieldId}-error`
  const hasError = Boolean(error)
  const hasHelper = Boolean(helper)

  return (
    <FieldWrapper
      id={fieldId}
      label={label}
      optional={optional}
      required={required}
      helper={helper}
      error={error}
      helperId={helperId}
      errorId={errorId}
    >
      <textarea
        ref={ref}
        id={fieldId}
        required={required}
        aria-invalid={hasError || undefined}
        aria-describedby={describedBy(helperId, errorId, hasHelper, hasError)}
        className={[FIELD_CLASSES, 'min-h-[96px] resize-y py-2', className]
          .filter(Boolean)
          .join(' ')}
        {...rest}
      />
    </FieldWrapper>
  )
})
