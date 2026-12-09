// ============================================================
// EVOLTRA — Skeleton (UI_UX_SPEC.md §11.3 Loading,
// TECH_SPEC.md §9.4)
//
// Aturan yang dipegang:
// - skeleton mengikuti bentuk konten final, bukan spinner
//   full-page (§11.1 #6, §11.3)
// - tidak berkedip cepat: animate-pulse (2 dtk) hanya dekoratif
// - BARU muncul setelah ±300 ms loading tanpa data, agar respons
//   cepat tidak berkedip (§11.3) → pakai useSkeletonVisible()
// - skeleton aria-hidden: data palsu tidak diumumkan (§11.1 #5)
// - warna dari token (--color-line), tanpa warna hardcode
// ============================================================

import { useEffect, useState } from 'react'

/** Jeda sebelum skeleton tampil (§11.3: ±300 ms). */
export const SKELETON_DELAY_MS = 300

/**
 * true hanya bila `loading` terus aktif selama `delayMs`.
 *
 * Respons cepat (< delayMs) → tidak pernah tampil, jadi tidak ada
 * kedip. Loading batal sebelum delay → langsung kembali false.
 */
export function useSkeletonVisible(
  loading: boolean,
  delayMs: number = SKELETON_DELAY_MS,
): boolean {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    if (!loading) {
      setVisible(false)
      return
    }
    const timer = window.setTimeout(() => setVisible(true), delayMs)
    return () => window.clearTimeout(timer)
  }, [loading, delayMs])

  return visible
}

export interface SkeletonProps {
  /** Ukuran/bentuk dari call site (mis. "h-4 w-40 rounded-full"). */
  className?: string
}

/**
 * Blok skeleton dasar. Selalu tampil — pembatasan 300 ms dilakukan
 * lewat useSkeletonVisible atau preset di bawah.
 */
export function Skeleton({ className }: SkeletonProps) {
  return (
    <span
      aria-hidden="true"
      className={['block animate-pulse bg-line', className].filter(Boolean).join(' ')}
    />
  )
}

export interface SkeletonTextProps {
  loading: boolean
  /** Jumlah baris; daftar memakai 3–5 kartu, teks memakai 2–4 (§11.3). */
  lines?: number
  className?: string
}

/** Baris-baris teks — bentuk akhir paragraf/daftar baris. */
export function SkeletonText({ loading, lines = 3, className }: SkeletonTextProps) {
  const visible = useSkeletonVisible(loading)
  if (!visible) return null

  return (
    <div aria-hidden="true" className={['space-y-2', className].filter(Boolean).join(' ')}>
      {Array.from({ length: lines }, (_, i) => (
        <Skeleton
          key={i}
          // Baris terakhir lebih pendek — meniru teks alami.
          className={`h-4 rounded-full ${i === lines - 1 && lines > 1 ? 'w-2/3' : 'w-full'}`}
        />
      ))}
    </div>
  )
}

export interface SkeletonCardProps {
  loading: boolean
  className?: string
}

/** Bagian visual kartu — tanpa gate delay, dipakai langsung bila sudah di-gate. */
function SkeletonCardVisual({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={[
        'rounded-card border border-line bg-surface p-4',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <Skeleton className="h-5 w-1/2 rounded-full" />
      <Skeleton className="mt-3 h-4 w-full rounded-full" />
      <Skeleton className="mt-2 h-4 w-3/4 rounded-full" />
    </div>
  )
}

/**
 * Kartu dengan bentuk judul + dua baris — meniru konten akhir
 * kartu daftar (§11.1 #6).
 */
export function SkeletonCard({ loading, className }: SkeletonCardProps) {
  const visible = useSkeletonVisible(loading)
  if (!visible) return null
  return <SkeletonCardVisual className={className} />
}

export interface SkeletonListProps {
  loading: boolean
  /** §11.3: 3–5 kartu untuk daftar. */
  count?: number
  className?: string
}

/** Deret kartu skeleton untuk daftar (§11.3). */
export function SkeletonList({ loading, count = 4, className }: SkeletonListProps) {
  const visible = useSkeletonVisible(loading)
  if (!visible) return null

  // Kartu dirender visual saja: gate delay sudah dilakukan di sini,
  // agar tidak ada jeda ganda per kartu.
  return (
    <div aria-hidden="true" className={['space-y-3', className].filter(Boolean).join(' ')}>
      {Array.from({ length: count }, (_, i) => (
        <SkeletonCardVisual key={i} />
      ))}
    </div>
  )
}
