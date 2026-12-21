// ============================================================
// EVOLTRA — Wadah overlay: sheet, modal, dialog (UI_UX_SPEC.md §7.6)
//
// Perilaku wajib §7.6:
// - fokus terperangkap di dalam overlay; fokus kembali ke pemicu
//   saat ditutup
// - Esc menutup overlay non-destruktif; dialog konfirmasi
//   memperlakukan Esc sebagai Batal (ConfirmDialog → onClose)
// - klik backdrop menutup sheet/modal; bisa dimatikan lewat
//   `closeOnBackdrop` / `dismissible` (dialog yang sedang memproses)
// - scroll halaman di belakang dikunci
// - sheet punya tombol tutup yang terlihat, bukan hanya swipe
// - header & footer tetap terlihat, hanya konten yang scroll
//
// Varian (tabel §7.6):
// - sheet  : mobile dari bawah + drag handle; desktop jadi modal
// - modal  : mobile full-width sheet; desktop centered max-w-md
// - dialog : centered max-w-sm di kedua platform
//
// Swipe-down (UI_UX §6.4 O01, §7.6): khusus varian sheet — tarik
// area drag handle + header ke bawah untuk menutup. Gerak ke atas
// tidak diikuti (hanya menutup, bukan membuka). Selalu ada tombol
// ✕/Esc sebagai alternatif (§7.6: aksi tidak boleh hanya gesture).
// ============================================================

import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type RefObject,
} from 'react'
import { createPortal } from 'react-dom'
import { IconButton } from './Button'

export type OverlayVariant = 'sheet' | 'modal' | 'dialog'

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'textarea:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ')

// Bentuk panel per varian (§7.6). Sheet & modal identik di desktop.
// `PANEL_SHAPE_LG` dipakai picker (§6.4: modal desktop max-w-lg);
// lebar ditulis penuh — kelas dinamis tidak terbaca scanner Tailwind,
// dan `md:max-w-lg` diurutkan sebelum `md:max-w-md` sehingga className
// tambahan tidak bisa meng-override-nya.
const PANEL_SHAPE: Record<OverlayVariant, string> = {
  sheet: 'rounded-t-sheet md:m-4 md:max-w-md md:rounded-card',
  modal: 'rounded-t-sheet md:m-4 md:max-w-md md:rounded-card',
  // Revisi user (21 Des 2026): margin dialog diperkecil `m-4` → `m-2`
  // agar kartu lebih lebar — teks tombol O05 (3 aksi) cukup satu baris.
  dialog: 'm-2 max-w-sm rounded-card',
}

const PANEL_SHAPE_LG: Record<'sheet' | 'modal', string> = {
  sheet: 'rounded-t-sheet md:m-4 md:max-w-lg md:rounded-card',
  modal: 'rounded-t-sheet md:m-4 md:max-w-lg md:rounded-card',
}

// Posisi vertikal: sheet/modal menempel di bawah pada mobile,
// dialog selalu di tengah.
const WRAPPER_LAYOUT: Record<OverlayVariant, string> = {
  sheet: 'items-end justify-center md:items-center',
  modal: 'items-end justify-center md:items-center',
  dialog: 'items-center justify-center',
}

const ANIMATION: Record<OverlayVariant, string> = {
  sheet: 'animate-[evoltra-sheet-up_200ms_ease-out]',
  modal: 'animate-[evoltra-sheet-up_200ms_ease-out]',
  dialog: 'animate-[evoltra-pop-in_150ms_ease-out]',
}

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

/** Jarak tarikan minimum agar swipe menutup sheet (UI_UX §6.4). */
const SWIPE_CLOSE_PX = 80

export interface ModalProps {
  open: boolean
  onClose: () => void
  /** Jadi judul dialog; dipakai juga sebagai accessible name. */
  title: string
  description?: string
  children?: ReactNode
  footer?: ReactNode
  variant?: OverlayVariant
  /** Klik backdrop menutup — default true (§7.6). */
  closeOnBackdrop?: boolean
  /**
   * false = tidak bisa ditutup sama sekali (Esc, backdrop, tombol tutup).
   * Dipakai ConfirmDialog saat proses berjalan (§6.11 O03).
   */
  dismissible?: boolean
  /** Elemen yang difokus saat dibuka — default fokus pertama di dalam panel. */
  initialFocusRef?: RefObject<HTMLElement | null>
  /**
   * Lebar panel di desktop: `md` (default, max-w-md) atau `lg`
   * (max-w-lg) — picker memakai `lg` sesuai UI_UX §6.4.
   */
  desktopWidth?: 'md' | 'lg'
  closeLabel?: string
  /** Kelas tambahan untuk panel (mis. padding). */
  className?: string
}

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  variant = 'modal',
  closeOnBackdrop = true,
  dismissible = true,
  initialFocusRef,
  desktopWidth = 'md',
  closeLabel = 'Tutup',
  className,
}: ModalProps) {
  const panelRef = useRef<HTMLDivElement>(null)
  const baseId = useId()
  const titleId = `${baseId}-title`
  const descriptionId = `${baseId}-description`

  // State swipe-down sheet (§6.4): `dragY` = jarak tarikan (px, ≥ 0)
  // yang mengikuti jari; diset ulang ke 0 bila dilepas di bawah
  // threshold atau dibatalkan.
  const [dragY, setDragY] = useState(0)
  // `dy` di ref: keputusan tutup pada pointerup tidak boleh menunggu
  // render (state bisa belum ter-flush saat event datang beruntun).
  const dragRef = useRef({ active: false, startY: 0, dy: 0 })
  const sheetSwipe = variant === 'sheet' && dismissible

  // Kunci scroll halaman di belakang overlay (§7.6).
  useEffect(() => {
    if (!open) return
    const { body, documentElement } = document
    const previousOverflow = body.style.overflow
    const previousPadding = body.style.paddingRight
    // Kompensasi scrollbar agar konten tidak bergeser.
    const scrollbarGap = window.innerWidth - documentElement.clientWidth
    body.style.overflow = 'hidden'
    if (scrollbarGap > 0) body.style.paddingRight = `${scrollbarGap}px`
    return () => {
      body.style.overflow = previousOverflow
      body.style.paddingRight = previousPadding
    }
  }, [open])

  // Esc (§7.6) — gerbang `dismissible` menahan Esc saat memproses.
  useEffect(() => {
    if (!open) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && dismissible) {
        event.stopPropagation()
        onClose()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [open, dismissible, onClose])

  // Fokus: simpan pemicu → fokus ke dalam panel → kembalikan saat tutup.
  useEffect(() => {
    if (!open) return
    const trigger =
      document.activeElement instanceof HTMLElement ? document.activeElement : null
    const panel = panelRef.current
    const target =
      initialFocusRef?.current ??
      panel?.querySelector<HTMLElement>(FOCUSABLE_SELECTOR) ??
      panel
    target?.focus()
    return () => {
      trigger?.focus()
    }
    // Dependensi sengaja hanya `open`: identitas `initialFocusRef` stabil
    // dan isinya sudah terisi saat efek ini berjalan.
  }, [open])

  if (!open || typeof document === 'undefined') return null

  const panelShape =
    desktopWidth === 'lg' && variant !== 'dialog' ? PANEL_SHAPE_LG[variant] : PANEL_SHAPE[variant]

  const onBackdropClick = (event: ReactMouseEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget) return
    if (!closeOnBackdrop || !dismissible) return
    onClose()
  }

  // --- Swipe-down (khusus sheet) ------------------------------------
  // Pemicu hanya area handle + header; target <button> (mis. tombol ✕)
  // diabaikan agar tetap bisa diklik tanpa memicu tarikan.
  const onGrabPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!sheetSwipe) return
    if ((event.target as HTMLElement).closest('button')) return
    dragRef.current = { active: true, startY: event.clientY, dy: 0 }
    // jsdom tidak mengimplementasikan pointer capture (uji) — bila
    // tak ada atau pointerId tidak valid, biarkan; perilaku tetap
    // benar selama pointer berada di atas area ini.
    try {
      event.currentTarget.setPointerCapture?.(event.pointerId)
    } catch {
      /* abaikan */
    }
  }

  const onGrabPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return
    const dy = event.clientY - dragRef.current.startY
    // Hanya ke bawah; tarikan ke atas tidak menggeser sheet.
    const y = dy > 0 ? dy : 0
    dragRef.current.dy = y
    setDragY(y)
  }

  const onGrabPointerEnd = () => {
    if (!dragRef.current.active) return
    dragRef.current.active = false
    if (dragRef.current.dy >= SWIPE_CLOSE_PX) onClose()
    else setDragY(0)
  }

  const onGrabPointerCancel = () => {
    dragRef.current.active = false
    dragRef.current.dy = 0
    setDragY(0)
  }

  // Focus trap: Tab dari elemen terakhir → pertama, Shift+Tab dari
  // pertama → terakhir (§7.6).
  const onPanelKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Tab') return
    const panel = panelRef.current
    if (!panel) return
    const focusables = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR))
    if (focusables.length === 0) {
      event.preventDefault()
      panel.focus()
      return
    }
    const first = focusables[0]
    const last = focusables[focusables.length - 1]
    const active = document.activeElement
    if (event.shiftKey) {
      if (active === first || active === panel || !panel.contains(active)) {
        event.preventDefault()
        last.focus()
      }
    } else if (active === last || !panel.contains(active)) {
      event.preventDefault()
      first.focus()
    }
  }

  return createPortal(
    <div
      className={`fixed inset-0 z-50 flex bg-overlay animate-[evoltra-fade-in_150ms_ease-out] ${WRAPPER_LAYOUT[variant]}`}
      onClick={onBackdropClick}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        tabIndex={-1}
        onKeyDown={onPanelKeyDown}
        className={[
          'flex max-h-[85dvh] w-full flex-col overflow-hidden',
          'bg-surface-raised text-ink shadow-raised',
          // Saat menarik: transisi dimatikan agar mengikuti jari 1:1;
          // saat kembali ke 0 (di bawah threshold) transisi aktif lagi.
          dragY > 0 ? '' : 'transition-transform duration-200',
          panelShape,
          ANIMATION[variant],
          className,
        ]
          .filter(Boolean)
          .join(' ')}
        style={dragY > 0 ? { transform: `translateY(${dragY}px)` } : undefined}
      >
        {/* Area pegangan sheet: drag handle + header (UI_UX §6.4). */}
        <div
          className="shrink-0 touch-none"
          onPointerDown={onGrabPointerDown}
          onPointerMove={onGrabPointerMove}
          onPointerUp={onGrabPointerEnd}
          onPointerCancel={onGrabPointerCancel}
        >
          {variant === 'sheet' && (
            <div
              aria-hidden="true"
              className="mx-auto mt-2 h-1 w-12 shrink-0 rounded-full bg-line md:hidden"
            />
          )}

          <div className="flex items-start justify-between gap-4 px-4 pb-3 pt-4">
            <div className="min-w-0">
              <h2 id={titleId} className="text-lg font-semibold text-ink">
                {title}
              </h2>
              {description && (
                <p id={descriptionId} className="mt-1 text-sm text-ink-muted">
                  {description}
                </p>
              )}
            </div>
            {/* Tombol tutup selalu terlihat (§7.6) — mati saat memproses. */}
            <IconButton
              label={closeLabel}
              icon={CLOSE_ICON}
              variant="ghost"
              onClick={() => {
                if (dismissible) onClose()
              }}
              disabled={!dismissible}
              className="-mr-2 shrink-0"
            />
          </div>
        </div>

        {/* Hanya konten yang scroll; header & footer tetap terlihat. */}
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4 text-sm text-ink">
          {children}
        </div>

        {footer && (
          <div className="flex flex-col gap-2 border-t border-line px-4 py-3 sm:flex-row sm:justify-end">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  )
}
