// ============================================================
// EVOLTRA — Dialog konfirmasi destruktif (UI_UX_SPEC.md §6.11 O03)
//
// Aturan O03:
// - fokus awal pada Batal
// - Esc = Batal; klik backdrop = Batal
// - tombol konfirmasi baru aktif SETELAH dialog tampil
//   (mencegah double tap pada tombol di daftar)
// - saat proses: label "Menghapus…" + disabled
//
// Saat `processing`, dialog sama sekali tidak bisa ditutup (Esc,
// backdrop, tombol tutup, dan Batal ikut nonaktif) agar permintaan
// yang sedang berjalan tidak ditinggalkan — mengikuti §7.6 "tidak
// menutup dialog konfirmasi yang sedang memproses". Fokus ikut
// berpindah ke tombol konfirmasi agar tidak jatuh ke body.
// ============================================================

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Button } from './Button'
import { Modal } from './Modal'

export interface ConfirmDialogProps {
  open: boolean
  title: string
  /** Isi pesan; boleh berupa node agar bisa menyertakan nama data. */
  message: ReactNode
  confirmLabel?: string
  cancelLabel?: string
  processing?: boolean
  processingLabel?: string
  /** Dipanggil saat pengguna memilih aksi aman (Batal/Esc/backdrop). */
  onCancel: () => void
  /** Dipanggil saat pengguna memilih aksi destruktif. */
  onConfirm: () => void
  tone?: 'danger' | 'primary'
  /**
   * Aksi ketiga opsional — **O05** (UI_UX_SPEC.md §6.11): urutan
   * visual "Tetap di sini" → "Buang perubahan" → "Simpan" (wireframe
   * O05). Bukan aksi destruktif: tidak butuh `armed`, selalu aktif
   * selama tidak `processing`.
   */
  tertiaryAction?: { label: string; onClick: () => void }
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Hapus',
  cancelLabel = 'Batal',
  processing = false,
  processingLabel = 'Menghapus…',
  onCancel,
  onConfirm,
  tone = 'danger',
  tertiaryAction,
}: ConfirmDialogProps) {
  const cancelRef = useRef<HTMLButtonElement>(null)
  const confirmRef = useRef<HTMLButtonElement>(null)
  const [armed, setArmed] = useState(false)

  // Tombol konfirmasi aktif setelah dialog tampil (O03).
  useEffect(() => {
    if (!open) {
      setArmed(false)
      return
    }
    const timer = window.setTimeout(() => setArmed(true), 0)
    return () => window.clearTimeout(timer)
  }, [open])

  // Selama proses, fokus tidak boleh tertinggal di tombol yang baru
  // saja menjadi disabled.
  useEffect(() => {
    if (processing) confirmRef.current?.focus()
  }, [processing])

  return (
    <Modal
      open={open}
      onClose={onCancel}
      title={title}
      variant="dialog"
      dismissible={!processing}
      initialFocusRef={cancelRef}
      closeLabel="Tutup dialog"
    >
      <p className="leading-relaxed text-ink-muted">{message}</p>

      {/* Satu baris penuh, tiap tombol `flex-1` (revisi user 21 Des
          2026): "ukuran setiap tombol sesuai kotak alert & hanya satu
          baris". Revisi lanjutan: `whitespace-nowrap` agar LABEL tidak
          pernah pecah 2 baris; padding `px-[6px]` (override px-4 Button
          — urutan string Tailwind `px-[…]` > `px-4`) + panel dialog
          `m-2` memberi ruang: teks 80+121+51 = 252 px + padding + gap
          ≤ 312 px konten di 360 px. Berlaku O03/O04 (2 tombol) & O05
          (3 tombol). */}
      <div className="mt-4 flex flex-row gap-2">
        <Button
          ref={cancelRef}
          variant="secondary"
          onClick={onCancel}
          disabled={processing}
          className="flex-1 whitespace-nowrap px-[6px]"
        >
          {cancelLabel}
        </Button>
        <Button
          ref={confirmRef}
          variant={tone === 'danger' ? 'danger' : 'primary'}
          onClick={onConfirm}
          // Saat memproses: loading = aria-disabled + klik ditahan, tapi
          // TIDAK disabled native — supaya tombol tetap fokusable dan fokus
          // tidak terlempar ke body (Button menahan klik saat loading).
          disabled={!armed}
          loading={processing}
          className="flex-1 whitespace-nowrap px-[6px]"
        >
          {processing ? processingLabel : confirmLabel}
        </Button>
        {tertiaryAction && (
          <Button
            variant="primary"
            onClick={tertiaryAction.onClick}
            disabled={processing}
            className="flex-1 whitespace-nowrap px-[6px]"
          >
            {tertiaryAction.label}
          </Button>
        )}
      </div>
    </Modal>
  )
}
