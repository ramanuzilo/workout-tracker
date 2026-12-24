// ============================================================
// EVOLTRA — uji data grafik Dashboard (revisi user 24 Des 2026:
// grafik Aktivitas + Volume per workout; UI_UX_SPEC §6.2)
//
// Fungsi murni (§12.1) → tanpa mock. Yang diunci tes ini:
// - `titikActivity`: harian lengkap termasuk hari 0 (celah),
//   agregasi mingguan di atas 180 hari, rentang 'all' dari sesi
//   pertama → hari ini (disuntik), sesi di luar rentang dibuang.
// - `titikVolume`: urut tanggal naik (§7.2), split kategori
//   wt/cal, `tanpaBeban` ⇔ volume null (§7.1 — penanda, bukan 0).
// ============================================================

import { describe, expect, it } from 'vitest'
import type { ExerciseCategory, SessionSummary } from '@/types/domain'
import { MAKS_HARI_HARIAN, titikActivity, titikVolume } from './chart-data'

function sesi(
  id: string,
  workoutDate: string,
  over: Partial<SessionSummary> = {},
): SessionSummary {
  const gabung = {
    exerciseCount: 1,
    setCount: 2,
    volume: 500 as number | null,
    ...over,
  }
  return {
    id,
    name: `Workout ${id}`,
    workoutDate,
    ...gabung,
    volumeWeightTraining:
      'volumeWeightTraining' in over ? over.volumeWeightTraining ?? null : gabung.volume,
    volumeCalisthenics:
      'volumeCalisthenics' in over ? over.volumeCalisthenics ?? null : null,
  }
}

/** Rentang tetap 7 hari: 12–18 Des 2026. */
const RENTANG = { from: '2026-12-12', to: '2026-12-18' }

describe('titikActivity — harian dengan celah (revisi 24 Des 2026)', () => {
  it('rentang 7 hari → 7 titik urut; hari tanpa workout tetap ada (jumlah 0)', () => {
    const items = [sesi('a', '2026-12-18'), sesi('b', '2026-12-15')]
    const hasil = titikActivity(items, RENTANG)

    expect(hasil.map((t) => t.tanggal)).toEqual([
      '2026-12-12',
      '2026-12-13',
      '2026-12-14',
      '2026-12-15',
      '2026-12-16',
      '2026-12-17',
      '2026-12-18',
    ])
    // Dua workout di dua hari → 5 celah bernilai 0 (sah, §6.2).
    expect(hasil.filter((t) => t.jumlah === 0)).toHaveLength(5)
    expect(hasil.find((t) => t.tanggal === '2026-12-15')?.jumlah).toBe(1)
    expect(hasil.find((t) => t.tanggal === '2026-12-18')?.jumlah).toBe(1)
  })

  it('dua workout pada hari yang sama → jumlah 2', () => {
    const items = [sesi('a', '2026-12-15'), sesi('b', '2026-12-15')]
    const hasil = titikActivity(items, RENTANG)
    expect(hasil.find((t) => t.tanggal === '2026-12-15')?.jumlah).toBe(2)
  })

  it('sesi di LUAR rentang dibuang (bukan bocor ke grafik)', () => {
    const items = [sesi('a', '2026-12-15'), sesi('x', '2026-11-01')]
    const hasil = titikActivity(items, RENTANG)
    expect(hasil).toHaveLength(7)
    expect(hasil.reduce((n, t) => n + t.jumlah, 0)).toBe(1)
  })

  it('rentang tidak valid (from > to) → []', () => {
    expect(titikActivity([sesi('a', '2026-12-15')], { from: '2026-12-18', to: '2026-12-12' })).toEqual([])
  })
})

describe("titikActivity — periode 'all' (tanpa rentang)", () => {
  it('rentang = sesi pertama → max(sesi terakhir, hariIni) — disuntik deterministik', () => {
    const items = [sesi('a', '2026-12-10'), sesi('b', '2026-12-16')]
    const hasil = titikActivity(items, null, '2026-12-18')

    // 10 → 18 Des = 9 titik (termasuk hari tanpa workout).
    expect(hasil).toHaveLength(9)
    expect(hasil[0].tanggal).toBe('2026-12-10')
    expect(hasil[8].tanggal).toBe('2026-12-18')
    expect(hasil.find((t) => t.tanggal === '2026-12-16')?.jumlah).toBe(1)
  })

  it('tanpa data sama sekali → []', () => {
    expect(titikActivity([], null, '2026-12-18')).toEqual([])
  })

  it('rentang panjang (> 180 hari) → agregasi MINGGUAN, bukan ratusan tick', () => {
    // Sesi 300 hari sebelum hariIni → totalHari 301 > 180.
    const hariIni = '2026-12-18'
    const items = [sesi('a', '2026-02-21'), sesi('b', '2026-12-16')]
    const hasil = titikActivity(items, null, hariIni)

    expect(hasil.length).toBeLessThan(MAKS_HARI_HARIAN)
    // 301 hari → ceil(301/7) = 43 titik mingguan.
    expect(hasil).toHaveLength(43)
    // Bucket 7 hari — jarak antar titik = 7 hari.
    expect(hasil[1].tanggal).toBe('2026-02-28')
    // Sesi 16 Des (offset 298) jatuh di bucket awal 12 Des 2026
    // (offset 294 = kelipatan 7 terbesar ≤ 298).
    expect(hasil.find((t) => t.tanggal === '2026-12-12')?.jumlah).toBe(1)
  })
})

describe('titikVolume — urut naik + split kategori (§7.2, §7.1)', () => {
  it('urut tanggal NAIK walau input terbalik (§7.2)', () => {
    const items = [sesi('c', '2026-12-18'), sesi('a', '2026-12-10'), sesi('b', '2026-12-15')]
    const hasil = titikVolume(items)
    expect(hasil.map((t) => t.date)).toEqual(['2026-12-10', '2026-12-15', '2026-12-18'])
  })

  it('split kategori: wt & cal per sesi', () => {
    const items = [
      sesi('a', '2026-12-15', {
        volume: 700,
        volumeWeightTraining: 600,
        volumeCalisthenics: 100,
      }),
    ]
    const hasil = titikVolume(items)
    expect(hasil[0]).toMatchObject({ id: 'a', date: '2026-12-15', wt: 600, cal: 100, tanpaBeban: false })
  })

  it('sesi tanpa load → tanpaBeban true, kedua kategori null (BUKAN 0 — §7.1)', () => {
    const items = [
      sesi('bw', '2026-12-15', {
        volume: null,
        volumeWeightTraining: null,
        volumeCalisthenics: null,
      }),
      sesi('wt', '2026-12-16'),
    ]
    const hasil = titikVolume(items)
    expect(hasil[0]).toMatchObject({ id: 'bw', wt: null, cal: null, tanpaBeban: true })
    expect(hasil[1].tanpaBeban).toBe(false)
    // Tidak ada nilai 0 yang dipalsukan ke deret.
    expect(hasil.every((t) => t.wt !== 0 && t.cal !== 0)).toBe(true)
  })

  it('kalistenik ber-beban (weighted calisthenics) tetap menyumbang angka', () => {
    const items = [
      sesi('cal', '2026-12-15', {
        volume: 100,
        volumeWeightTraining: null,
        volumeCalisthenics: 100,
      }),
    ]
    const hasil = titikVolume(items)
    expect(hasil[0].cal).toBe(100)
    expect(hasil[0].wt).toBeNull()
    expect(hasil[0].tanpaBeban).toBe(false)
  })
})

/** Kategori dipakai untuk memastikan tipe import tetap hidup. */
const _cekTipe: ExerciseCategory[] = ['weight_training', 'calisthenics']
void _cekTipe
