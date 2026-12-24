// ============================================================
// EVOLTRA — uji kalkulasi domain (TECH_SPEC.md §12.1 tabel
// "src/lib/calculations.test.ts", backlog T2-07)
//
// Mencakup SELURUH tabel §12.1 + acceptance backlog (format
// id-ID §7.6/D19). Semua fungsi murni → tanpa mock.
// ============================================================

import { describe, expect, it } from 'vitest'
import type { WorkoutSet } from '@/types/domain'
import {
  buildProgressPoints,
  exerciseVolume,
  formatNumberID,
  hasExternalLoad,
  round2,
  sessionVolume,
  setVolume,
  topSetWeight,
  totalReps,
  volumePerKategori,
} from './calculations'

/** Builder set singkat — nomor urut tidak memengaruhi kalkulasi. */
const set = (weight: number, reps: number): WorkoutSet => ({
  setNumber: 1,
  weight,
  reps,
})

describe('round2 & setVolume (§7.1–§7.2)', () => {
  it('Rounding: 2.5 × 3 = 7.5', () => {
    expect(setVolume(2.5, 3)).toBe(7.5)
  })

  it('setVolume membulatkan ke 2 desimal (error floating point)', () => {
    expect(setVolume(0.1, 0.2)).toBe(0.02)
    expect(round2(1.005)).toBe(1.01)
    expect(round2(2.3456)).toBe(2.35)
  })
})

describe('exerciseVolume — tabel §12.1', () => {
  it('Volume 3 set: 20×10 + 20×10 + 25×8 = 600', () => {
    const sets = [set(20, 10), set(20, 10), set(25, 8)]
    expect(exerciseVolume(sets)).toBe(600)
  })

  it('Bodyweight only (weight 0) → null, bukan 0 (§7.1)', () => {
    expect(exerciseVolume([set(0, 10), set(0, 12)])).toBeNull()
  })

  it('Mixed load: 0×10 + 10×5 = 50 (set tanpa beban diabaikan)', () => {
    expect(exerciseVolume([set(0, 10), set(10, 5)])).toBe(50)
  })

  it('Empty sets [] → volume null', () => {
    expect(exerciseVolume([])).toBeNull()
  })

  it('hasExternalLoad membedakan bodyweight murni dari mixed', () => {
    expect(hasExternalLoad([set(0, 10)])).toBe(false)
    expect(hasExternalLoad([set(0, 10), set(10, 5)])).toBe(true)
    expect(hasExternalLoad([])).toBe(false)
  })
})

describe('sessionVolume (§7.1)', () => {
  it('menjumlah exercise volume yang punya external load', () => {
    const entries = [
      { sets: [set(20, 10), set(20, 10), set(25, 8)] }, // 600
      { sets: [set(10, 5)] }, // 50
    ]
    expect(sessionVolume(entries)).toBe(650)
  })

  it('exercise bodyweight diabaikan; tanpa satu pun → null', () => {
    expect(sessionVolume([{ sets: [set(0, 10)] }, { sets: [set(0, 12)] }])).toBeNull()
    expect(sessionVolume([{ sets: [set(0, 10)] }, { sets: [set(10, 5)] }])).toBe(50)
    expect(sessionVolume([])).toBeNull()
  })
})

describe('volumePerKategori — pemecah kategori grafik (revisi 24 Des 2026)', () => {
  it('pecah per kategori: wt 600 + cal 100; sesi campur tidak tercampur', () => {
    const hasil = volumePerKategori([
      { category: 'weight_training', sets: [set(60, 10)] }, // 600
      { category: 'calisthenics', sets: [set(20, 5)] }, // 100
      { category: 'calisthenics', sets: [set(0, 12)] }, // tanpa load
    ])
    expect(hasil).toEqual({ weightTraining: 600, calisthenics: 100 })
  })

  it('kategori tanpa external load → null, bukan 0 (§7.1)', () => {
    const hasil = volumePerKategori([
      { category: 'weight_training', sets: [set(0, 10)] },
      { category: 'calisthenics', sets: [set(0, 12)] },
    ])
    expect(hasil).toEqual({ weightTraining: null, calisthenics: null })
  })

  it('hanya satu kategori ber-beban → kategori lain null', () => {
    const hasil = volumePerKategori([
      { category: 'weight_training', sets: [set(40, 8)] }, // 320
      { category: 'calisthenics', sets: [set(0, 15)] },
    ])
    expect(hasil).toEqual({ weightTraining: 320, calisthenics: null })
  })

  it('daftar kosong → kedua kategori null', () => {
    expect(volumePerKategori([])).toEqual({ weightTraining: null, calisthenics: null })
  })

  it('kedua kategori null ⇔ sessionVolume null (invarian)', () => {
    const tanpaLoad = [
      { category: 'weight_training' as const, sets: [set(0, 10)] },
      { category: 'calisthenics' as const, sets: [set(0, 12)] },
    ]
    expect(volumePerKategori(tanpaLoad)).toEqual({ weightTraining: null, calisthenics: null })
    expect(sessionVolume(tanpaLoad)).toBeNull()

    const adaLoad = [
      { category: 'weight_training' as const, sets: [set(30, 5)] },
      { category: 'calisthenics' as const, sets: [set(10, 8)] },
    ]
    const hasil = volumePerKategori(adaLoad)
    expect(hasil.weightTraining !== null || hasil.calisthenics !== null).toBe(true)
    expect(sessionVolume(adaLoad)).not.toBeNull()
  })
})

describe('topSetWeight & totalReps — tabel §12.1', () => {
  it('Top set: 20, 25, 22.5 → 25', () => {
    expect(topSetWeight([set(20, 10), set(25, 8), set(22.5, 6)])).toBe(25)
  })

  it('Total reps: 10, 10, 8 → 28 (termasuk set tanpa beban)', () => {
    expect(totalReps([set(20, 10), set(20, 10), set(25, 8)])).toBe(28)
    expect(totalReps([set(0, 10), set(10, 5)])).toBe(15)
  })

  it('Empty sets → topWeight null, reps 0 (tabel §12.1)', () => {
    expect(topSetWeight([])).toBeNull()
    expect(totalReps([])).toBe(0)
  })

  it('bodyweight murni → topWeight null (bukan 0)', () => {
    expect(topSetWeight([set(0, 10)])).toBeNull()
  })
})

describe('buildProgressPoints — tabel §12.1 (per tanggal)', () => {
  it('Dua sesi tanggal sama digabung: topWeight maks, reps dijumlah', () => {
    const points = buildProgressPoints([
      { date: '2026-01-10', sets: [set(20, 10), set(20, 10)] },
      { date: '2026-01-10', sets: [set(25, 8), set(0, 10)] },
    ])

    expect(points).toHaveLength(1)
    expect(points[0]).toEqual({ date: '2026-01-10', topWeight: 25, totalReps: 38 })
  })

  it('tanggal berbeda jadi titik terpisah, terurut menaik', () => {
    const points = buildProgressPoints([
      { date: '2026-03-05', sets: [set(30, 5)] },
      { date: '2026-01-20', sets: [set(20, 10)] },
      { date: '2026-02-14', sets: [set(25, 8)] },
    ])

    expect(points.map((p) => p.date)).toEqual([
      '2026-01-20',
      '2026-02-14',
      '2026-03-05',
    ])
    expect(points.map((p) => p.topWeight)).toEqual([20, 25, 30])
    expect(points.map((p) => p.totalReps)).toEqual([10, 8, 5])
  })

  it('hari tanpa external load → topWeight null (gap chart), reps tetap', () => {
    const points = buildProgressPoints([{ date: '2026-01-10', sets: [set(0, 12)] }])

    expect(points).toEqual([{ date: '2026-01-10', topWeight: null, totalReps: 12 }])
  })

  it('gabungan hari: satu sesi load + satu sesi bodyweight → topWeight tetap ada', () => {
    const points = buildProgressPoints([
      { date: '2026-01-10', sets: [set(0, 12)] },
      { date: '2026-01-10', sets: [set(22.5, 6)] },
    ])

    expect(points).toEqual([{ date: '2026-01-10', topWeight: 22.5, totalReps: 18 }])
  })

  it('tanpa entri sama sekali → []', () => {
    expect(buildProgressPoints([])).toEqual([])
  })
})

describe('formatNumberID — §7.6 format id-ID (D19)', () => {
  it('ribuan memakai titik: 12450 → "12.450"', () => {
    expect(formatNumberID(12450)).toBe('12.450')
    expect(formatNumberID(1000)).toBe('1.000')
  })

  it('desimal memakai koma: 62.5 → "62,5"', () => {
    expect(formatNumberID(62.5)).toBe('62,5')
    expect(formatNumberID(7.5)).toBe('7,5')
  })

  it('angka bulat & nol tanpa desimal palsu', () => {
    expect(formatNumberID(600)).toBe('600')
    expect(formatNumberID(0)).toBe('0')
  })

  it('konsisten dengan hasil kalkulasi (volume 600, top 22.5)', () => {
    expect(formatNumberID(exerciseVolume([set(20, 10), set(20, 10), set(25, 8)])!)).toBe(
      '600',
    )
    expect(formatNumberID(topSetWeight([set(22.5, 6)])!)).toBe('22,5')
  })
})
