// ============================================================
// EVOLTRA — ExerciseBlock (UI_UX_SPEC.md §6.3 wireframe + "Anatomi",
// TECH_SPEC.md §7.6, §7.7, backlog T2-12/T2-13)
//
// Kartu satu exercise di editor: nomor urut + nama, meta kategori
// · tipe tracking (label manusia, §6.12/D19), **volume per
// exercise** (§7.6: `null` → `N/A`, bukan `0 kg`), daftar set, dan
// aksi set (§6.3 "Set row — aturan interaksi").
//
// Dua render (keputusan D4: "kartu di mobile, tabel di desktop —
// dua render, data sama"):
// - `<768 px` → kartu + baris grid (`SetRow varian="kartu"`)
// - `≥768 px` → `<table>` dengan header `Set / Reps / [Beban (kg)] /
//   aksi` (`SetRow varian="tabel"`)
// Keduanya dirender dengan kelas tampilan berlawanan (`md:hidden` /
// `hidden md:block`) sehingga hanya satu yang terlihat & interaktif
// (elemen `hidden` tidak dapat difokuskan). Baris aksi **satu** di
// bawah keduanya (bukan duplikat).
//
// Cakupan:
// - T2-12: render + input reps/beban per `tracking_type` + volume.
// - T2-13: **Tambah Set** (selalu), **Salin set terakhir** (hanya
//   bila ada set berisi §6.3), ikon **Hapus set** per baris.
//   Menu `⋯` (hapus exercise) menyusul T2-20.
// ============================================================

import { useEffect, useRef } from 'react'
import type { WorkoutExercise, WorkoutSet } from '@/types/domain'
import { exerciseVolume, formatNumberID } from '@/lib/calculations'
import { LABEL_KATEGORI, LABEL_TRACKING } from '@/features/exercises/labels'
import { setSalinanTerakhir } from '../editor-reducer'
import { Button } from '@/components/ui/Button'
import { SetRow, kolomKartu } from './SetRow'

export interface ExerciseBlockProps {
  /** Nomor urut tampil (1-based, turunan dari posisi — §8.5). */
  nomor: number
  entry: WorkoutExercise
  /** `updateSet` reducer (§8.5) untuk set pada index ini. */
  onChangeSet: (setIndex: number, patch: Partial<WorkoutSet>) => void
  /** Tambah satu set KOSONG di bawah (§8.5 `addSet`). */
  onTambahSet: () => void
  /** Hapus set ke-`setIndex` (tanpa dialog + toast Urungkan, §6.3). */
  onHapusSet: (setIndex: number) => void
  /** Salin set terakhir yang terisi ke set baru (§6.3). */
  onSalinSetTerakhir: () => void
  /**
   * Buka **O02 Copy Previous** untuk exercise ini (§6.3 "Salin dari
   * sesi sebelumnya"; selalu dirender — bila tak ada riwayat modal
   * menampilkan empty state, UI_UX §6.5).
   */
  onSalinSebelumnya: () => void
  /**
   * Fokus ke input reps set pertama saat exercise baru ditambahkan
   * (§6.3 "Default & asumsi"). Dikirim ke BARIS PERTAMA pada kedua
   * varian render — hanya varian yang terlihat yang benar-benar
   * bisa menerima fokus (elemen `display:none` diabaikan browser).
   */
  fokusSet?: boolean
  /**
   * Error per set dari `validateDraft` saat submit gagal validasi
   * (T2-16, §8.7#2), sudah DISARING per exercise oleh halaman dan
   * di-key **index set** (`${i}`, string — bentuk turunan dari
   * `DraftErrors.sets`); diteruskan ke `SetRow` sebagai `errSubmit`
   * (kelengkapan menunggu save, §7.3).
   */
  errSets?: Record<string, { reps?: string; weight?: string }>
  /**
   * Target fokus saat submit gagal — set yang salah & field-nya
   * (§7.3 "Fokus error"). Referensi stabil dari state halaman (objek
   * baru hanya tiap submit gagal) agar `SetRow` tidak mencuri fokus
   * saat re-render biasa.
   */
  fokusSetError?: { set: number; field: 'reps' | 'weight' } | null
  /**
   * Epoch (naik tiap submit gagal) untuk fokus tombol **Tambah Set**
   * saat exercise tanpa set. Number, bukan boolean — boolean `true`
   * yang tidak berubah tidak memicu ulang efek fokus.
   */
  fokusTambahSetEpoch?: number | null
}

const KELAS_HEADER_KOL = 'pb-1 text-left text-sm font-medium text-ink-muted'

const IKON_TAMBAH = (
  <svg
    aria-hidden="true"
    className="h-4 w-4"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
  >
    <path d="M12 5v14M5 12h14" />
  </svg>
)

const IKON_SALIN = (
  <svg
    aria-hidden="true"
    className="h-4 w-4"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <rect x="9" y="9" width="11" height="11" rx="2" />
    <path d="M5 15V6a2 2 0 0 1 2-2h9" />
  </svg>
)

/** ↺ — **Salin dari sesi sebelumnya** (O02, UI_UX §6.3 wireframe). */
const IKON_SEBELUMNYA = (
  <svg
    aria-hidden="true"
    className="h-4 w-4"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
    <path d="M3 3v5h5" />
  </svg>
)

export function ExerciseBlock({
  nomor,
  entry,
  onChangeSet,
  onTambahSet,
  onHapusSet,
  onSalinSetTerakhir,
  onSalinSebelumnya,
  fokusSet,
  errSets,
  fokusSetError,
  fokusTambahSetEpoch,
}: ExerciseBlockProps) {
  const ex = entry.exercise
  const sets = entry.sets
  const tambahSetRef = useRef<HTMLButtonElement>(null)

  // Fokus tombol **Tambah Set** saat submit gagal karena exercise ini
  // tanpa set (T2-16, §7.3 "Fokus error" + scroll into view). Epoch
  // naik tiap submit gagal → efek berjalan ulang walau targetnya sama.
  useEffect(() => {
    if (fokusTambahSetEpoch === null || fokusTambahSetEpoch === undefined) return undefined
    const t = window.setTimeout(() => {
      tambahSetRef.current?.focus()
      tambahSetRef.current?.scrollIntoView?.({ block: 'center' })
    }, 0)
    return () => window.clearTimeout(t)
  }, [fokusTambahSetEpoch])
  const pakaiBeban = (ex?.trackingType ?? 'weighted') !== 'bodyweight'

  // Volume derivatif per exercise (§7.6) — `null` tampil N/A.
  const volume = exerciseVolume(sets)
  const teksVolume = volume === null ? 'N/A' : `${formatNumberID(volume)} kg`

  // Salin set terakhir hanya bila ada minimal satu set berisi (§6.3).
  const salinan = setSalinanTerakhir(entry)

  const barisSet = (varian: 'tabel' | 'kartu') =>
    sets.map((set, i) => (
      <SetRow
        key={`${varian}-${i}`}
        varian={varian}
        nomor={i + 1}
        reps={set.reps}
        weight={set.weight}
        trackingType={ex?.trackingType ?? 'weighted'}
        autoFokus={Boolean(fokusSet) && i === 0}
        errSubmit={errSets?.[String(i)]}
        fokusSubmit={fokusSetError && fokusSetError.set === i ? fokusSetError : null}
        onChange={(patch) => onChangeSet(i, patch)}
        onHapus={() => onHapusSet(i)}
      />
    ))

  return (
    <li className="rounded-card border border-line bg-surface p-4">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-semibold text-ink">
            {nomor}. {ex?.name ?? ''}
          </h2>
          <p className="text-sm text-ink-muted">
            {ex ? `${LABEL_KATEGORI[ex.category]} · ${LABEL_TRACKING[ex.trackingType]}` : ''}
          </p>
        </div>
        <p className="shrink-0 text-sm text-ink-muted">
          Volume:{' '}
          <span className="font-semibold text-ink" data-testid="volume-exercise">
            {teksVolume}
          </span>
        </p>
      </div>

      {/* Data lama bisa punya 0 set (§8.8 / Q-state) — tampilkan
          "Tidak ada set", jangan crash (UI_UX tabel edge case);
          tombol Tambah Set tetap ada agar bisa dipulihkan. */}
      {sets.length === 0 && (
        <p className="text-sm text-ink-muted">Tidak ada set</p>
      )}

      {/* --- Mobile (<768 px): kartu + grid baris --- */}
      {sets.length > 0 && (
        <div className="md:hidden">
          <div
            className={`${kolomKartu(pakaiBeban)} pb-1 text-sm font-medium text-ink-muted`}
          >
            <span className="text-center">Set</span>
            <span>Reps</span>
            {pakaiBeban && <span>Beban (kg)</span>}
            <span aria-hidden="true" />
          </div>
          {barisSet('kartu')}
        </div>
      )}

      {/* --- Desktop (≥768 px): tabel --- */}
      {sets.length > 0 && (
        <div className="hidden md:block">
          <table className="w-full border-collapse">
            <caption className="sr-only">Set untuk {ex?.name ?? ''}</caption>
            <thead>
              <tr className="border-b border-line">
                <th scope="col" className={`w-16 ${KELAS_HEADER_KOL} text-center`}>
                  Set
                </th>
                <th scope="col" className={`w-40 ${KELAS_HEADER_KOL}`}>
                  Reps
                </th>
                {pakaiBeban && (
                  <th scope="col" className={KELAS_HEADER_KOL}>
                    Beban (kg)
                  </th>
                )}
                <th scope="col" className={`${KELAS_HEADER_KOL} text-right`}>
                  <span className="sr-only">Aksi</span>
                </th>
              </tr>
            </thead>
            <tbody>{barisSet('tabel')}</tbody>
          </table>
        </div>
      )}

      {/* --- Aksi set (§6.3): Tambah Set selalu; Salin set terakhir
          hanya bila ada set berisi; Salin dari sesi sebelumnya selalu
          (O02 — modal yang menjelaskan bila kosong). Mobile menumpuk,
          desktop sejajar. */}
      <div className="mt-3 flex flex-col gap-2 md:flex-row md:flex-wrap">
        <Button
          ref={tambahSetRef}
          variant="secondary"
          icon={IKON_TAMBAH}
          onClick={onTambahSet}
          className="w-full md:w-auto"
        >
          Tambah Set
        </Button>
        {salinan && (
          <Button
            variant="ghost"
            icon={IKON_SALIN}
            onClick={onSalinSetTerakhir}
            className="w-full md:w-auto"
          >
            Salin set terakhir
          </Button>
        )}
        <Button
          variant="ghost"
          icon={IKON_SEBELUMNYA}
          onClick={onSalinSebelumnya}
          className="w-full md:w-auto"
        >
          Salin dari sesi sebelumnya
        </Button>
      </div>
    </li>
  )
}

export default ExerciseBlock
