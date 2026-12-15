// ============================================================
// EVOLTRA — ExerciseBlock (UI_UX_SPEC.md §6.3 wireframe + "Anatomi",
// TECH_SPEC.md §7.6, §7.7, backlog T2-12)
//
// Kartu satu exercise di editor: nomor urut + nama, meta kategori
// · tipe tracking (label manusia, §6.12/D19), **volume per
// exercise** (§7.6: `null` → `N/A`, bukan `0 kg`), dan daftar set.
//
// Dua render (keputusan D4: "kartu di mobile, tabel di desktop —
// dua render, data sama"):
// - `<768 px` → kartu + baris grid (`SetRow varian="kartu"`)
// - `≥768 px` → `<table>` dengan header `Set / Reps / Beban (kg)`
//   (`SetRow varian="tabel"`)
// Keduanya dirender dengan kelas tampilan berlawanan (`md:hidden` /
// `hidden md:block`) sehingga hanya satu yang terlihat & interaktif
// (elemen `hidden` tidak dapat difokuskan).
//
// Cakupan T2-12: render + input reps/beban per `tracking_type` +
// volume. Aksi (Tambah Set, Salin set terakhir, menu ⋯) menyusul
// T2-13/T2-20.
// ============================================================

import type { WorkoutExercise, WorkoutSet } from '@/types/domain'
import { exerciseVolume, formatNumberID } from '@/lib/calculations'
import { LABEL_KATEGORI, LABEL_TRACKING } from '@/features/exercises/labels'
import { SetRow } from './SetRow'

export interface ExerciseBlockProps {
  /** Nomor urut tampil (1-based, turunan dari posisi — §8.5). */
  nomor: number
  entry: WorkoutExercise
  /** `updateSet` reducer (§8.5) untuk set pada index ini. */
  onChangeSet: (setIndex: number, patch: Partial<WorkoutSet>) => void
  /**
   * Fokus ke input reps set pertama saat exercise baru ditambahkan
   * (§6.3 "Default & asumsi"). Dikirim ke BARIS PERTAMA pada kedua
   * varian render — hanya varian yang terlihat yang benar-benar
   * bisa menerima fokus (elemen `display:none` diabaikan browser).
   */
  fokusSet?: boolean
}

const KELAS_HEADER_KOL = 'pb-1 text-left text-sm font-medium text-ink-muted'

export function ExerciseBlock({ nomor, entry, onChangeSet, fokusSet }: ExerciseBlockProps) {
  const ex = entry.exercise
  const sets = entry.sets

  // Volume derivatif per exercise (§7.6) — `null` tampil N/A.
  const volume = exerciseVolume(sets)
  const teksVolume = volume === null ? 'N/A' : `${formatNumberID(volume)} kg`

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
        onChange={(patch) => onChangeSet(i, patch)}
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
          "Tidak ada set", jangan crash (UI_UX tabel edge case). */}
      {sets.length === 0 && (
        <p className="text-sm text-ink-muted">Tidak ada set</p>
      )}

      {/* --- Mobile (<768 px): kartu + grid baris --- */}
      {sets.length > 0 && (
        <div className="md:hidden">
          <div className="grid grid-cols-[2.5rem_1fr_1fr] gap-2 pb-1 text-sm font-medium text-ink-muted">
            <span className="text-center">Set</span>
            <span>Reps</span>
            <span>Beban (kg)</span>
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
                <th scope="col" className={KELAS_HEADER_KOL}>
                  Beban (kg)
                </th>
              </tr>
            </thead>
            <tbody>{barisSet('tabel')}</tbody>
          </table>
        </div>
      )}
    </li>
  )
}

export default ExerciseBlock
