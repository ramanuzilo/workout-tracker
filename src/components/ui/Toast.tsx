// ============================================================
// EVOLTRA — Toast (UI_UX_SPEC.md §6.11 tabel Toast, §7.7)
//
// | Jenis  | Durasi | Catatan                          |
// |--------|--------|----------------------------------|
// | sukses | 3–4 dtk| default 4 dtk                    |
// | info   | 3 dtk  |                                  |
// | error  | 5 dtk  | warna danger, aria-live assertive|
// | undo   | 5 dtk  | tombol "Urungkan"                |
//
// Aturan §6.11:
// - maksimal SATU toast; toast baru menggantikan yang lama
// - mobile: bottom-center di atas bottom nav (bottom-24 = 96 px,
//   sesuai padding bawah konten §5.1 + aman area)
// - desktop: top-right (top-20 = 80 px, di bawah top nav 64 px)
// - tidak menutupi sticky save bar / bottom nav — region bersifat
//   pointer-events-none, hanya kartu yang menerima pointer
// - aria-live="polite" untuk sukses/info/undo, "assertive" untuk error
// - error yang butuh tindakan memakai banner, bukan toast (§6.11)
// ============================================================

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { Button, IconButton } from './Button'

export type ToastVariant = 'success' | 'info' | 'error' | 'undo'

export interface ToastAction {
  label: string
  onClick: () => void
}

export interface ToastOptions {
  /** Menimpa durasi bawaan varian. */
  duration?: number
  action?: ToastAction
}

interface ToastItem {
  id: string
  message: string
  variant: ToastVariant
  duration: number
  action?: ToastAction
}

const DEFAULT_DURATION: Record<ToastVariant, number> = {
  success: 4000,
  info: 3000,
  error: 5000,
  undo: 5000,
}

export interface ToastApi {
  show: (message: string, options?: ToastOptions & { variant?: ToastVariant }) => string
  success: (message: string, options?: ToastOptions) => string
  info: (message: string, options?: ToastOptions) => string
  error: (message: string, options?: ToastOptions) => string
  /** Toast "Set dihapus." dengan aksi Urungkan (§6.11). */
  undo: (message: string, onUndo: () => void, options?: Omit<ToastOptions, 'action'>) => string
  /** Tanpa argumen menutup toast yang sedang tampil. */
  dismiss: (id?: string) => void
}

const ToastContext = createContext<ToastApi | null>(null)

const CLOSE_ICON = (
  <svg aria-hidden="true" className="h-5 w-5" viewBox="0 0 24 24" fill="none">
    <path
      d="M6 6l12 12M18 6L6 18"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
    />
  </svg>
)

const VARIANT_BORDER: Record<ToastVariant, string> = {
  success: 'border-l-success',
  info: 'border-l-primary',
  error: 'border-l-danger',
  undo: 'border-l-line-strong',
}

// bottom-24 (96 px) = di atas bottom nav + aksi tengah yang terangkat
// (§5.1); md: top-20 (80 px) = di bawah top nav 64 px (§8.2).
const REGION_CLASSES = [
  'pointer-events-none fixed inset-x-0 bottom-24 z-[70]',
  'flex flex-col items-center gap-2 px-4',
  'md:bottom-auto md:left-auto md:right-4 md:top-20 md:items-end md:px-0',
].join(' ')

function ToastCard({ toast, onDismiss }: { toast: ToastItem; onDismiss: (id: string) => void }) {
  return (
    <div
      className={[
        'pointer-events-auto flex w-full max-w-sm items-center gap-2',
        'rounded-card border border-l-4 border-line bg-surface-raised px-3 shadow-raised',
        'animate-[evoltra-fade-in_150ms_ease-out]',
        VARIANT_BORDER[toast.variant],
      ].join(' ')}
    >
      <p className="min-w-0 flex-1 break-words py-2 text-sm text-ink">{toast.message}</p>

      {toast.action && (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            onDismiss(toast.id)
            toast.action?.onClick()
          }}
          className="shrink-0"
        >
          {toast.action.label}
        </Button>
      )}

      <IconButton
        label="Tutup notifikasi"
        icon={CLOSE_ICON}
        variant="ghost"
        onClick={() => onDismiss(toast.id)}
        className="shrink-0"
      />
    </div>
  )
}

function ToastRegion({ toast, onDismiss }: { toast: ToastItem | null; onDismiss: (id: string) => void }) {
  if (typeof document === 'undefined') return null

  const polite = toast && toast.variant !== 'error' ? toast : null
  const assertive = toast?.variant === 'error' ? toast : null

  // Dua live region persisten: konten disuntik ke region yang sudah ada
  // di DOM sejak awal, supaya pengumuman aksesibel selalu terpicu.
  return createPortal(
    <>
      <div className={REGION_CLASSES} aria-live="polite" aria-atomic="true">
        {polite && <ToastCard toast={polite} onDismiss={onDismiss} />}
      </div>
      <div className={REGION_CLASSES} aria-live="assertive" aria-atomic="true">
        {assertive && <ToastCard toast={assertive} onDismiss={onDismiss} />}
      </div>
    </>,
    document.body,
  )
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToastState] = useState<ToastItem | null>(null)
  const toastRef = useRef<ToastItem | null>(null)
  const timerRef = useRef<number | null>(null)
  const counterRef = useRef(0)

  const setToast = useCallback((item: ToastItem | null) => {
    toastRef.current = item
    setToastState(item)
  }, [])

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }, [])

  const dismiss = useCallback(
    (id?: string) => {
      const current = toastRef.current
      // Hanya menutup toast yang dimaksud; id asing diabaikan.
      if (current && id && current.id !== id) return
      clearTimer()
      setToast(null)
    },
    [clearTimer, setToast],
  )

  const show = useCallback(
    (message: string, options: ToastOptions & { variant?: ToastVariant } = {}) => {
      const variant = options.variant ?? 'success'
      counterRef.current += 1
      const item: ToastItem = {
        id: `toast-${counterRef.current}`,
        message,
        variant,
        duration: options.duration ?? DEFAULT_DURATION[variant],
        action: options.action,
      }
      // Maksimal satu toast: timer lama dibersihkan, toast lama tergantikan.
      clearTimer()
      setToast(item)
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null
        setToast(null)
      }, item.duration)
      return item.id
    },
    [clearTimer, setToast],
  )

  const success = useCallback(
    (message: string, options?: ToastOptions) => show(message, { ...options, variant: 'success' }),
    [show],
  )
  const info = useCallback(
    (message: string, options?: ToastOptions) => show(message, { ...options, variant: 'info' }),
    [show],
  )
  const error = useCallback(
    (message: string, options?: ToastOptions) => show(message, { ...options, variant: 'error' }),
    [show],
  )
  const undo = useCallback(
    (message: string, onUndo: () => void, options?: Omit<ToastOptions, 'action'>) =>
      show(message, { ...options, variant: 'undo', action: { label: 'Urungkan', onClick: onUndo } }),
    [show],
  )

  // Bersihkan timer saat provider dilepas.
  useEffect(() => clearTimer, [clearTimer])

  const api = useMemo<ToastApi>(
    () => ({ show, success, info, error, undo, dismiss }),
    [show, success, info, error, undo, dismiss],
  )

  return (
    <ToastContext.Provider value={api}>
      {children}
      <ToastRegion toast={toast} onDismiss={dismiss} />
    </ToastContext.Provider>
  )
}

export function useToast(): ToastApi {
  const context = useContext(ToastContext)
  if (!context) {
    throw new Error('useToast harus dipakai di dalam <ToastProvider>.')
  }
  return context
}
