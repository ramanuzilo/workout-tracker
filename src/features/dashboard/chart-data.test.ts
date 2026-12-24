// ============================================================
// EVOLTRA — uji data grafik Dashboard (revisi user 24 Des 2026:
// heatmap Aktivitas + line Volume per hari; UI_UX_SPEC §6.2)
//
// Fungsi murni (§12.1) → tanpa mock. Yang diunci tes ini:
// - `titikActivity`: harian lengkap termasuk hari 0 (celah),
//   agregasi mingguan di atas 180 hari (`satuan: 'minggu'`),
//   rentang 'all' dari sesi pertama → hari ini (disuntik), sesi di
//   luar rentang dibuang.
// - `gridAktivitas`: strip ≤ 42 titik / bucket mingguan; grid 7
//   baris kolom-major di atasnya; sel luar rentang = null.
// - `titikVolume`: urut tanggal naik (§7.2), SATU titik per tanggal
//   (dua workout sehari digabung), split kategori wt/cal,
//   `tanpaBeban` ⇔ ada sesi tanpa load pada tanggal itu (§7.1).
// ============================================================

import { describe, expect, it } from 'vitest'
import type { SessionSummary } from '@/types/domain'
import {
  gridAktivitas,
  MAKS_STRIP,
  titikActivity,
  titikVolume,
} from './chart-data'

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

    expect(hasil.satuan).toBe('hari')
    expect(hasil.titik.map((t) => t.tanggal)).toEqual([
      '2026-12-12',
      '2026-12-13',
      '2026-12-14',
      '2026-12-15',
      '2026-12-16',
      '2026-12-17',
      '2026-12-18',
    ])
    // Dua workout di dua hari → 5 celah bernilai 0 (sah, §6.2).
    expect(hasil.titik.filter((t) => t.jumlah === 0)).toHaveLength(5)
    expect(hasil.titik.find((t) => t.tanggal === '2026-12-15')?.jumlah).toBe(1)
    expect(hasil.titik.find((t) => t.tanggal === '2026-12-18')?.jumlah).toBe(1)
  })

  it('dua workout pada hari yang sama → jumlah 2', () => {
    const items = [sesi('a', '2026-12-15'), sesi('b', '2026-12-15')]
    const hasil = titikActivity(items, RENTANG)
    expect(hasil.titik.find((t) => t.tanggal === '2026-12-15')?.jumlah).toBe(2)
  })

  it('sesi di LUAR rentang dibuang (bukan bocor ke grafik)', () => {
    const items = [sesi('a', '2026-12-15'), sesi('x', '2026-11-01')]
    const hasil = titikActivity(items, RENTANG)
    expect(hasil.titik).toHaveLength(7)
    expect(hasil.titik.reduce((n, t) => n + t.jumlah, 0)).toBe(1)
  })

  it('rentang tidak valid (from > to) → titik kosong', () => {
    const hasil = titikActivity([sesi('a', '2026-12-15')], { from: '2026-12-18', to: '2026-12-12' })
    expect(hasil.titik).toEqual([])
  })
})

describe("titikActivity — periode 'all' (tanpa rentang)", () => {
  it('rentang = sesi pertama → max(sesi terakhir, hariIni) — disuntik deterministik', () => {
    const items = [sesi('a', '2026-12-10'), sesi('b', '2026-12-16')]
    const hasil = titikActivity(items, null, '2026-12-18')

    // 10 → 18 Des = 9 titik (termasuk hari tanpa workout).
    expect(hasil.satuan).toBe('hari')
    expect(hasil.titik).toHaveLength(9)
    expect(hasil.titik[0].tanggal).toBe('2026-12-10')
    expect(hasil.titik[8].tanggal).toBe('2026-12-18')
    expect(hasil.titik.find((t) => t.tanggal === '2026-12-16')?.jumlah).toBe(1)
  })

  it('tanpa data sama sekali → titik kosong', () => {
    expect(titikActivity([], null, '2026-12-18').titik).toEqual([])
  })

  it('rentang panjang (> 180 hari) → satuan mingguan, bukan ratusan tick', () => {
    // Sesi 300 hari sebelum hariIni → totalHari 301 > 180.
    const hariIni = '2026-12-18'
    const items = [sesi('a', '2026-02-21'), sesi('b', '2026-12-16')]
    const hasil = titikActivity(items, null, hariIni)

    expect(hasil.satuan).toBe('minggu')
    expect(hasil.titik.length).toBeLessThan(181)
    // 301 hari → ceil(301/7) = 43 titik mingguan.
    expect(hasil.titik).toHaveLength(43)
    // Bucket 7 hari — jarak antar titik = 7 hari.
    expect(hasil.titik[1].tanggal).toBe('2026-02-28')
    // Sesi 16 Des (offset 298) jatuh di bucket awal 12 Des 2026
    // (offset 294 = kelipatan 7 terbesar ≤ 298).
    expect(hasil.titik.find((t) => t.tanggal === '2026-12-12')?.jumlah).toBe(1)
  })
})

describe('gridAktivitas — pola per periode (sentuhan akhir 24 Des 2026)', () => {
  it('periode 7 hari (≤7 titik) → grid 3 kolom, pola 3-3-1 row-major', () => {
    const items = Array.from({ length: 7 }, (_, i) => sesi(`s${i}`, `2026-12-1${i}`)) // 10–16 Des
    const aktivitas = titikActivity(items, { from: '2026-12-10', to: '2026-12-16' })
    expect(aktivitas.titik).toHaveLength(7)
    const grid = gridAktivitas(aktivitas)

    expect(grid.mode).toBe('grid')
    expect(grid.kolom).toBe(3)
    expect(grid.baris).toHaveLength(3)
    expect(grid.baris.map((b) => b.filter((s) => s !== null).length)).toEqual([3, 3, 1])
    // Row-major: baris 1 = titik 0–2, baris 2 = 3–5, baris 3 = 6.
    expect(grid.baris[0][0]).toEqual(aktivitas.titik[0])
    expect(grid.baris[1][0]).toEqual(aktivitas.titik[3])
    expect(grid.baris[2][0]).toEqual(aktivitas.titik[6])
    // Sel luar pola = null (dirender aria-hidden).
    expect(grid.baris[2][1]).toBeNull()
    expect(grid.baris[2][2]).toBeNull()
  })

  it('periode 30 hari (8–30 titik) → grid 6 kolom, 5 baris penuh', () => {
    const items = [sesi('a', '2026-12-18')]
    const aktivitas = titikActivity(items, { from: '2026-11-19', to: '2026-12-18' })
    expect(aktivitas.titik).toHaveLength(30) // 19–30 Nov (12) + 1–18 Des (18)
    const grid = gridAktivitas(aktivitas)

    expect(grid.mode).toBe('grid')
    expect(grid.kolom).toBe(6)
    expect(grid.baris).toHaveLength(5)
    expect(grid.baris.every((b) => b.every((s) => s !== null))).toBe(true)
    expect(grid.baris[0][0]).toEqual(aktivitas.titik[0])
    expect(grid.baris[4][5]).toEqual(aktivitas.titik[29]) // row-major terakhir
  })

  it('31–MAKS_STRIP titik harian → strip 1 baris (perilaku lama tetap)', () => {
    const items = [sesi('a', '2026-12-18')]
    const aktivitas = titikActivity(items, { from: '2026-11-07', to: '2026-12-18' })
    expect(aktivitas.titik).toHaveLength(MAKS_STRIP) // 24 + 18 = 42 hari
    const grid = gridAktivitas(aktivitas)

    expect(grid.mode).toBe('strip')
    expect(grid.baris).toHaveLength(1)
    expect(grid.baris[0]).toHaveLength(MAKS_STRIP)
    expect(grid.baris[0].every((s) => s !== null)).toBe(true)
  })

  it('bucket mingguan → strip (bukan grid 7 baris)', () => {
    const items = [sesi('a', '2026-02-21'), sesi('b', '2026-12-16')]
    const grid = gridAktivitas(titikActivity(items, null, '2026-12-18'))

    expect(grid.mode).toBe('strip')
    expect(grid.baris).toHaveLength(1)
    expect(grid.baris[0]).toHaveLength(43)
  })

  it('harian > MAKS_STRIP → grid 7 baris, kolom-major (titik[i] → baris i%7)', () => {
    // 50 hari rentang (16 Nov 2026 – 4 Jan 2027 — tahun diganti
    // agar from < to) → 50 titik harian.
    const items = [sesi('a', '2026-12-15')]
    const aktivitas = titikActivity(items, { from: '2026-11-16', to: '2027-01-04' })
    expect(aktivitas.titik).toHaveLength(50)
    const grid = gridAktivitas(aktivitas)

    expect(grid.mode).toBe('grid')
    expect(grid.kolom).toBe(8)
    expect(grid.baris).toHaveLength(7)
    // 50 titik → 8 kolom; baris 0 terisi penuh (8 sel), baris 1–6
    // berisi 7 sel + 1 sel kosong (null) di kolom terakhir.
    expect(grid.baris[0]).toHaveLength(8)
    expect(grid.baris[0].every((s) => s !== null)).toBe(true)
    expect(grid.baris[1].filter((s) => s !== null)).toHaveLength(7)
    expect(grid.baris[6].filter((s) => s !== null)).toHaveLength(7)
    // Urutan kronologis terjaga: baris 0 kolom 0 = titik pertama,
    // baris 0 kolom 7 = titik terakhir (index 49 → 49%7=0).
    expect(grid.baris[0][0]).toEqual(aktivitas.titik[0])
    expect(grid.baris[0][7]).toEqual(aktivitas.titik[49])
  })

  it('tanpa titik → strip kosong (tanpa error)', () => {
    const grid = gridAktivitas({ titik: [], satuan: 'hari' })
    expect(grid).toEqual({ mode: 'strip', kolom: 0, baris: [[]] })
  })
})

describe('titikVolume — urut naik + gabung per tanggal (§7.2, §7.1)', () => {
  it('urut tanggal NAIK walau input terbalik (§7.2)', () => {
    const items = [sesi('c', '2026-12-18'), sesi('a', '2026-12-10'), sesi('b', '2026-12-15')]
    const hasil = titikVolume(items)
    expect(hasil.map((t) => t.date)).toEqual(['2026-12-10', '2026-12-15', '2026-12-18'])
  })

  it('dua workout pada tanggal sama → SATU titik, volume dijumlah', () => {
    const items = [
      sesi('a', '2026-12-15', { volume: 600, volumeWeightTraining: 600, volumeCalisthenics: null }),
      sesi('b', '2026-12-15', { volume: 500, volumeWeightTraining: 500, volumeCalisthenics: null }),
    ]
    const hasil = titikVolume(items)
    expect(hasil).toHaveLength(1)
    expect(hasil[0]).toMatchObject({ date: '2026-12-15', wt: 1100, tanpaBeban: false })
  })

  it('split kategori: wt & cal per tanggal', () => {
    const items = [
      sesi('a', '2026-12-15', {
        volume: 700,
        volumeWeightTraining: 600,
        volumeCalisthenics: 100,
      }),
    ]
    const hasil = titikVolume(items)
    expect(hasil[0]).toMatchObject({ date: '2026-12-15', wt: 600, cal: 100, tanpaBeban: false })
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
    expect(hasil[0]).toMatchObject({ date: '2026-12-15', wt: null, cal: null, tanpaBeban: true })
    expect(hasil[1].tanpaBeban).toBe(false)
    // Tidak ada nilai 0 yang dipalsukan ke deret.
    expect(hasil.every((t) => t.wt !== 0 && t.cal !== 0)).toBe(true)
  })

  it('campur dalam 1 hari (ber-beban + tanpa load) → penanda TETAP + volume tetap ada', () => {
    const items = [
      sesi('a', '2026-12-15', { volume: 600, volumeWeightTraining: 600, volumeCalisthenics: null }),
      sesi('bw', '2026-12-15', {
        volume: null,
        volumeWeightTraining: null,
        volumeCalisthenics: null,
      }),
    ]
    const hasil = titikVolume(items)
    expect(hasil).toHaveLength(1)
    expect(hasil[0]).toMatchObject({ wt: 600, tanpaBeban: true })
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
