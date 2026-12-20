// ============================================================
// EVOLTRA — uji kontrak metrik Progress (UI_UX_SPEC.md §6.8,
// §9.3, TECH_SPEC.md §7.1/§7.6, backlog T3-07)
//
// `metrics.ts` adalah satu-sumber judul/satuan/nilai metrik untuk
// kartu chart, ringkasan, tooltip, dan tabel — tes ini mengunci
// kontraknya agar keempat tampilan tidak pernah berbeda.
// ============================================================

import { describe, expect, it } from 'vitest'
import type { ProgressPoint } from '@/types/domain'
import {
  JUDUL_METRIK,
  LABEL_METRIK,
  MAKS_LABEL_X,
  METRIK,
  SATUAN,
  formatDenganSatuan,
  formatSelTabel,
  intervalLabelX,
  nilaiTitik,
  semuaNull,
  terakhir,
  terbaik,
} from './metrics'

function titik(date: string, topWeight: number | null, totalReps: number): ProgressPoint {
  return { date, topWeight, totalReps }
}

describe('nilaiTitik & format (§6.8, §7.1)', () => {
  it('weight = top set (beban tertinggi); null DITERUSKAN sebagai gap, bukan 0', () => {
    const p = titik('2026-12-05', null, 40)
    expect(nilaiTitik(p, 'weight')).toBeNull()
    expect(nilaiTitik(titik('2026-12-05', 62.5, 40), 'weight')).toBe(62.5)
  })

  it('reps = total reps seluruh set pada tanggal itu', () => {
    expect(nilaiTitik(titik('2026-12-05', 62.5, 40), 'reps')).toBe(40)
  })

  it('formatDenganSatuan: angka id-ID + satuan; null → "—" (bukan 0)', () => {
    expect(formatDenganSatuan(62.5, 'weight')).toBe('62,5 kg')
    expect(formatDenganSatuan(40, 'reps')).toBe('40 reps')
    expect(formatDenganSatuan(null, 'weight')).toBe('—')
    expect(formatDenganSatuan(null, 'reps')).toBe('—')
  })

  it('formatSelTabel: weight bersatuan kg, reps angka polos (§6.8)', () => {
    expect(formatSelTabel(62.5, 'weight')).toBe('62,5 kg')
    expect(formatSelTabel(40, 'reps')).toBe('40')
    expect(formatSelTabel(null, 'weight')).toBe('—')
    expect(formatSelTabel(null, 'reps')).toBe('—')
  })
})

describe('terakhir & terbaik (§9.3 anatomi kartu)', () => {
  const tiga = [
    titik('2026-11-10', 50, 30),
    titik('2026-12-05', 62.5, 55),
    titik('2026-12-12', 55, 40),
  ]

  it('terakhir = titik TERBARU; terbaik = maksimum seluruh titik', () => {
    expect(terakhir(tiga, 'weight')).toBe(55)
    expect(terbaik(tiga, 'weight')).toBe(62.5)
    expect(terakhir(tiga, 'reps')).toBe(40)
    expect(terbaik(tiga, 'reps')).toBe(55)
  })

  it('null diabaikan saat mencari maksimum (bodyweight tidak jadi 0)', () => {
    const campur = [titik('2026-12-05', null, 40), titik('2026-12-12', 55, 45)]
    expect(terbaik(campur, 'weight')).toBe(55)
    expect(terakhir(campur, 'weight')).toBe(55)
  })

  it('semua null / daftar kosong → null (bukan 0)', () => {
    const bodyweight = [titik('2026-12-05', null, 40), titik('2026-12-12', null, 45)]
    expect(terbaik(bodyweight, 'weight')).toBeNull()
    expect(terakhir(bodyweight, 'weight')).toBeNull()
    expect(terbaik([], 'weight')).toBeNull()
    expect(terakhir([], 'reps')).toBeNull()
  })
})

describe('semuaNull — pengganti chart kosong (§9.7)', () => {
  it('true hanya bila ADA titik dan semuanya tanpa nilai', () => {
    const bodyweight = [titik('2026-12-05', null, 40), titik('2026-12-12', null, 45)]
    expect(semuaNull(bodyweight, 'weight')).toBe(true)
    // reps selalu punya nilai → chart tetap tampil
    expect(semuaNull(bodyweight, 'reps')).toBe(false)
  })

  it('campur null & nilai → false (chart dengan gap, §7.1)', () => {
    const campur = [titik('2026-12-05', null, 40), titik('2026-12-12', 55, 45)]
    expect(semuaNull(campur, 'weight')).toBe(false)
  })

  it('daftar kosong → false (empty state yang menangani, bukan catatan ini)', () => {
    expect(semuaNull([], 'weight')).toBe(false)
  })
})

describe('label sumbu X — subset agar tidak bertumpuk (§6.8)', () => {
  it('≤ MAKS_LABEL_X titik → tampilkan semua label (interval 0)', () => {
    expect(intervalLabelX(1)).toBe(0)
    expect(intervalLabelX(MAKS_LABEL_X)).toBe(0)
    expect(MAKS_LABEL_X).toBe(6)
  })

  it('>6 titik → jumlah label tampil tetap ≤ 6', () => {
    for (const n of [7, 10, 12, 13, 18, 19, 30, 31]) {
      const interval = intervalLabelX(n)
      const labelTampil = Math.ceil(n / (interval + 1))
      expect(labelTampil).toBeLessThanOrEqual(MAKS_LABEL_X)
      expect(labelTampil).toBeGreaterThanOrEqual(1)
    }
  })

  it('30 titik → interval 4 (ceil(30/6)-1)', () => {
    expect(intervalLabelX(30)).toBe(4)
  })
})

describe('konstanta label (§6.8 tabel metrik, §9.3)', () => {
  it('judul menyebut metrik + agregasi', () => {
    expect(JUDUL_METRIK.weight).toBe('Beban tertinggi per sesi')
    expect(JUDUL_METRIK.reps).toBe('Total reps per sesi')
  })

  it('urutan segmented Weight → Reps, default Weight (§9.3)', () => {
    expect(METRIK).toEqual(['weight', 'reps'])
    expect(LABEL_METRIK).toEqual({ weight: 'Weight', reps: 'Reps' })
    expect(SATUAN).toEqual({ weight: 'kg', reps: 'reps' })
  })
})
