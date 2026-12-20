// ============================================================
// EVOLTRA — integration test data progres
// (TECH_SPEC.md §6.3 `getExerciseEntries`, §7.2, backlog T3-06)
//
// Memakai PostgREST tiruan (`klienPostgrestTiruanEntri`) untuk
// menguji `getExerciseEntries` + `buildProgressPoints` end-to-end
// terhadap seed eksplisit dengan DUA exercise berbeda:
//
// - Hanya exercise yang dipilih yang kembali (A ≠ B, tanggal sama
//   sekalipun).
// - Hasil = hitungan MANUAL dari data set mentah (bukan sekadar
//   memanggil fungsi yang sama dua kali).
// - Dua sesi tanggal sama → digabung §7.2 (topWeight maks, reps
//   dijumlah).
// - Hari tanpa external load → `topWeight = null` (gap), bukan 0.
// - Hasil terurut tanggal naik meski seed diberi acak.
//
// Filter `user_id` TIDAK ada di client — pembatasan milik pemakai
// oleh RLS (§6.2) dan diverifikasi `npm run test:security`; tiruan
// menolak `eq('user_id')` agar pelanggarannya gagal terlihat.
// ============================================================

import { describe, expect, it } from 'vitest'
import { getExerciseEntries, type ExerciseEntry } from '@/features/progress/api'
import { buildProgressPoints } from '@/lib/calculations'
import { klienPostgrestTiruanEntri, type EntriSeed } from '@/test/postgrest-tiruan'

const A = 'ex-a' // weighted
const B = 'ex-b' // bodyweight

/** Seed satu kemunculan exercise dalam satu sesi. `set` = [weight, reps]. */
function entri(
  exerciseId: string,
  sessionId: string,
  date: string,
  set: [number, number][],
): EntriSeed {
  return {
    exercise_id: exerciseId,
    workout_sessions: { id: sessionId, workout_date: date, user_id: 'user-a' },
    workout_sets: set.map(([weight, reps]) => ({ weight, reps })),
  }
}

function klien(rows: EntriSeed[]) {
  return klienPostgrestTiruanEntri(rows) as unknown as NonNullable<
    Parameters<typeof getExerciseEntries>[1]
  >
}

/**
 * Pemetaan MENTAH baris seed → bentuk entri (urutan seed apa adanya).
 * Dipakai untuk memastikan `getExerciseEntries` tidak mengubah
 * tanggal/reps/ban berat satu pun — silang-verifikasi §12.5.
 */
function manualEntri(rows: EntriSeed[]): ExerciseEntry[] {
  return rows.map((r) => ({
    date: r.workout_sessions.workout_date,
    sets: r.workout_sets.map((s, i) => ({
      setNumber: i + 1,
      weight: s.weight,
      reps: s.reps,
    })),
  }))
}

/** Urut tanggal naik (membandingkan dua daftar tanpa peduli urutan input). */
function urutTanggal(list: ExerciseEntry[]): ExerciseEntry[] {
  return [...list].sort((a, b) => a.date.localeCompare(b.date))
}

/**
 * Ekspektasi angka dari DATA SET MENTAH (TECH_SPEC §12.5 "cocok
 * dengan hitungan manual"): `date → [topWeight|null, totalReps]`,
 * dihitung terpisah dari `buildProgressPoints`.
 */
function manualAngka(rows: EntriSeed[]): [string, number | null, number][] {
  const tanggal = [...new Set(rows.map((r) => r.workout_sessions.workout_date))].sort()
  return tanggal.map((date) => {
    const hari = rows.filter((r) => r.workout_sessions.workout_date === date)
    const beban = hari.flatMap((r) =>
      r.workout_sets.filter((s) => s.weight > 0).map((s) => s.weight),
    )
    const reps = hari.reduce(
      (sum, r) => sum + r.workout_sets.reduce((n, s) => n + s.reps, 0),
      0,
    )
    return [date, beban.length ? Math.max(...beban) : null, reps]
  })
}

/**
 * Seed: A (weighted) 4 baris / 3 tanggal — dua sesi pada 5 Des;
 * B (bodyweight) 2 baris dengan SATU tanggal yang sama dengan A.
 */
function seed(): EntriSeed[] {
  return [
    entri(B, 's-b1', '2026-12-05', [[0, 15]]),
    entri(A, 's-a3', '2026-11-28', [[80, 8]]),
    entri(A, 's-a2', '2026-12-05', [[0, 10]]), // sesi kedua di tanggal sama
    entri(A, 's-a1', '2026-12-05', [[100, 5], [90, 5]]),
    entri(A, 's-a0', '2026-12-12', [[102.5, 3]]),
    entri(B, 's-b0', '2026-11-30', [[0, 20], [0, 12]]),
  ]
}

describe('getExerciseEntries — dua exercise berbeda (T3-06)', () => {
  it('hanya entri exercise yang dipilih — A dan B tidak tercampur', async () => {
    const k = klien(seed())

    const hasilA = await getExerciseEntries(A, k)
    const hasilB = await getExerciseEntries(B, k)

    expect(hasilA).toHaveLength(4)
    expect(hasilB).toHaveLength(2)

    // 5 Des dimiliki kedua exercise → tanggal sama TIDAK berarti campur.
    const tanggalA = hasilA.map((e) => e.date)
    const tanggalB = hasilB.map((e) => e.date)
    expect(tanggalA).toContain('2026-12-05')
    expect(tanggalB).toContain('2026-12-05')
    expect(hasilA.filter((e) => e.date === '2026-11-30')).toHaveLength(0)
    expect(hasilB.filter((e) => e.date === '2026-11-28')).toHaveLength(0)

    // Jumlah baris = jumlah seed exercise itu (seluruh riwayat, tanpa pagination).
    const jumlahA = seed().filter((r) => r.exercise_id === A).length
    expect(hasilA).toHaveLength(jumlahA)
  })

  it('hasil identik dengan hitungan manual dari data set mentah', async () => {
    const rows = seed().filter((r) => r.exercise_id === A)
    const hasil = await getExerciseEntries(A, klien(seed()))

    // Bentuk entri: tanggal + seluruh set, tanpa hilang/tambah satu pun.
    expect(urutTanggal(hasil)).toEqual(urutTanggal(manualEntri(rows)))

    // Angka per tanggal: top set & total reps dihitung manual dari seed.
    expect(buildProgressPoints(hasil)).toEqual(
      manualAngka(rows).map(([date, topWeight, totalReps]) => ({
        date,
        topWeight,
        totalReps,
      })),
    )
  })

  it('dua sesi tanggal sama → satu titik: topWeight maks, reps dijumlah (§7.2)', async () => {
    const points = buildProgressPoints(await getExerciseEntries(A, klien(seed())))

    const tgl5 = points.filter((p) => p.date === '2026-12-05')
    expect(tgl5).toHaveLength(1)
    // sesi 100×5 + 90×5, sesi 0×10 → top 100, reps 5+5+10 = 20
    expect(tgl5[0]).toEqual({ date: '2026-12-05', topWeight: 100, totalReps: 20 })
  })

  it('hari tanpa external load → topWeight null (gap), reps tetap dijumlah', async () => {
    const points = buildProgressPoints(await getExerciseEntries(B, klien(seed())))

    expect(points.map((p) => p.topWeight)).toEqual([null, null])
    expect(points.map((p) => p.totalReps)).toEqual([32, 15]) // 20+12, lalu 15
    expect(points.every((p) => p.topWeight !== 0)).toBe(true) // null ≠ 0
  })

  it('hasil terurut tanggal naik meski seed diberi urutan acak', async () => {
    const acak = [...seed()].reverse()
    const points = buildProgressPoints(await getExerciseEntries(A, klien(acak)))
    const dates = points.map((p) => p.date)

    expect(dates).toEqual([...dates].sort())
    expect(dates).toEqual(['2026-11-28', '2026-12-05', '2026-12-12'])
  })

  it('exercise tanpa riwayat → [] (bukan error)', async () => {
    const hasil = await getExerciseEntries('ex-kosong', klien(seed()))

    expect(hasil).toEqual([])
    expect(buildProgressPoints(hasil)).toEqual([])
  })
})
