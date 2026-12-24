// ============================================================
// EVOLTRA — kalkulasi domain (TECH_SPEC.md §7.1–§7.3, §7.6,
// backlog T2-07)
//
// Aturan inti §7.1:
// - set volume = external load × reps
// - exercise/session volume = Σ set dengan weight > 0
// - exercise tanpa external load → volume `null` → UI `N/A`/`—`,
//   BUKAN 0 (D19 / tabel §7.6)
// - chart weight per sesi = top set weight; chart reps = total reps
// - titik tanpa external load tidak diplot sebagai 0 (gap)
//
// Semua fungsi murni (tanpa I/O) agar mudah diuji §12.1.
// ============================================================

import type { ExerciseCategory, ProgressPoint, WorkoutSet } from '@/types/domain'

/** Pembulatan 2 desimal aman terhadap error floating point. */
export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100
}

/** Volume satu set = beban × reps (§7.1). */
export function setVolume(weight: number, reps: number): number {
  return round2(weight * reps)
}

/** Ada set dengan beban eksternal (> 0)? (bodyweight murni → false) */
export function hasExternalLoad(sets: WorkoutSet[]): boolean {
  return sets.some((s) => s.weight > 0)
}

/**
 * Volume satu exercise: Σ set dengan `weight > 0`.
 * `null` = tidak ada external load (bukan 0, §7.1).
 */
export function exerciseVolume(sets: WorkoutSet[]): number | null {
  if (!hasExternalLoad(sets)) return null
  return round2(
    sets.reduce((sum, s) => (s.weight > 0 ? sum + s.weight * s.reps : sum), 0),
  )
}

/**
 * Volume satu sesi = Σ exercise volume yang punya external load.
 * Bila tidak ada satu pun → `null` (bukan 0).
 */
export function sessionVolume(entries: { sets: WorkoutSet[] }[]): number | null {
  let total = 0
  let hasAny = false
  for (const entry of entries) {
    const vol = exerciseVolume(entry.sets)
    if (vol !== null) {
      total += vol
      hasAny = true
    }
  }
  return hasAny ? round2(total) : null
}

/**
 * Volume satu sesi terpecah per kategori exercise (revisi user
 * 24 Des 2026 — grafik Dashboard: batang terpisah weight training
 * vs calisthenics).
 *
 * Aturan per kategori mengikuti `sessionVolume` §7.1: Σ exercise
 * volume yang punya external load; bila tidak ada satu pun → `null`
 * (bukan 0). Kedua kategori `null` ⇔ `sessionVolume` `null`.
 */
export function volumePerKategori(entries: {
  category: ExerciseCategory
  sets: WorkoutSet[]
}[]): { weightTraining: number | null; calisthenics: number | null } {
  const hitung = (kategori: ExerciseCategory): number | null => {
    let total = 0
    let hasAny = false
    for (const entry of entries) {
      if (entry.category !== kategori) continue
      const vol = exerciseVolume(entry.sets)
      if (vol !== null) {
        total += vol
        hasAny = true
      }
    }
    return hasAny ? round2(total) : null
  }
  return { weightTraining: hitung('weight_training'), calisthenics: hitung('calisthenics') }
}

/**
 * Beban tertinggi di antara set ber-external load.
 * `null` bila tidak ada (titik chart di-skip, bukan 0).
 */
export function topSetWeight(sets: WorkoutSet[]): number | null {
  const loaded = sets.filter((s) => s.weight > 0)
  if (loaded.length === 0) return null
  return Math.max(...loaded.map((s) => s.weight))
}

/** Total reps seluruh set (termasuk set tanpa beban). */
export function totalReps(sets: WorkoutSet[]): number {
  return sets.reduce((sum, s) => sum + s.reps, 0)
}

/**
 * Titik progres per tanggal (§7.1 "Chart selalu per satu
 * exercise"): satu hari bisa punya > 1 sesi → digabung —
 * - `topWeight` = nilai tertinggi hari itu (`null` bila tak ada
 *   external load sama sekali hari itu)
 * - `totalReps` = jumlah seluruh reps hari itu
 *
 * Output terurut tanggal menaik (`YYYY-MM-DD` → localeCompare).
 */
export function buildProgressPoints(
  entries: { date: string; sets: WorkoutSet[] }[],
): ProgressPoint[] {
  const byDate = new Map<string, { topWeight: number | null; totalReps: number }>()

  for (const entry of entries) {
    const current = byDate.get(entry.date) ?? { topWeight: null, totalReps: 0 }
    const top = topSetWeight(entry.sets)
    byDate.set(entry.date, {
      topWeight:
        top === null
          ? current.topWeight
          : current.topWeight === null
            ? top
            : Math.max(current.topWeight, top),
      totalReps: current.totalReps + totalReps(entry.sets),
    })
  }

  return [...byDate.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, v]) => ({ date, ...v }))
}

// ------------------------------------------------------------
// Format tampilan (§7.6, UI_UX D19)
//
// Satu format konsisten di seluruh aplikasi: `id-ID` — pemisah
// ribuan titik, desimal koma ("12.450", "62,5"). Unit ("kg")
// ditambahkan oleh call site agar angka tetap bebas satuan.
// ------------------------------------------------------------

const FORMAT_ID = new Intl.NumberFormat('id-ID')

/** Angka format Indonesia: `12450 → "12.450"`, `62.5 → "62,5"`. */
export function formatNumberID(value: number): string {
  return FORMAT_ID.format(value)
}
