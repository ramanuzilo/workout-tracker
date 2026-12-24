// ============================================================
// EVOLTRA — uji Dashboard API (TECH_SPEC.md §8.4, §8.9, backlog T3-04)
//
// Mock client Supabase: memeriksa kontrak `hitungPeriode` — filter
// tanggal lokal 7/30, `'all'` tanpa filter + pagination klien
// (limit 500, cap 10 halaman → `truncated`), agregasi (volume null
// bila tanpa external load; 0 tetap 0), dan pemetaan error §6.7.
// `agregasiRingkasan` diuji sebagai fungsi murni.
//
// Tanggal dibekukan via fake Date (`toFake: ['Date']`) sehingga
// ekspektasi string ISO deterministik.
// ============================================================

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AppError } from '@/lib/errors'

const h = vi.hoisted(() => ({
  from: vi.fn(),
}))

vi.mock('@/lib/supabase', () => ({
  supabase: { from: h.from },
}))

import {
  agregasiRingkasan,
  HAL_SUMMARY,
  hitungPeriode,
  MAKS_HALAMAN,
} from './api'

interface Hasil {
  data: unknown
  error: unknown
}

/** Baris nested §6.6 — volume 10×10 = 100 kg, 1 set. */
function baris(id: string, workoutDate: string, weight = 10) {
  return {
    id,
    name: `Sesi ${id}`,
    workout_date: workoutDate,
    workout_exercises: [{ workout_sets: [{ reps: 10, weight }] }],
  }
}

/** `n` baris untuk menguji pagination (limit 500 → butuh > 500). */
function banyak(n: number, workoutDate: string, weight = 10) {
  return Array.from({ length: n }, (_, i) => baris(`s-${i}`, workoutDate, weight))
}

/** Chain builder thenable (pola `history/api.test.ts`). */
function builder(hasil: Hasil) {
  const b = {
    select: vi.fn(),
    order: vi.fn(),
    range: vi.fn(),
    gte: vi.fn(),
    lte: vi.fn(),
    eq: vi.fn(),
    then: (onOk: (v: Hasil) => unknown, onErr?: (e: unknown) => unknown) =>
      Promise.resolve(hasil).then(onOk, onErr),
  }
  b.select.mockReturnThis()
  b.order.mockReturnThis()
  b.range.mockReturnThis()
  b.gte.mockReturnThis()
  b.lte.mockReturnThis()
  b.eq.mockReturnThis()
  return b
}

/**
 * `h.from` mengembalikan builder untuk halaman ke-`i` (berurutan) —
 * untuk menguji loop pagination klien.
 */
function siapkanHalaman(daftar: Hasil[]) {
  let n = 0
  h.from.mockImplementation(() => {
    const hasil = daftar[Math.min(n, daftar.length - 1)]
    n += 1
    return builder(hasil)
  })
}

beforeEach(() => {
  vi.clearAllMocks()
  // Bekukan tanggal: 19 Des 2026 12:00 lokal.
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 19, 12, 0, 0))
  siapkanHalaman([{ data: [], error: null }])
})

afterEach(() => {
  vi.useRealTimers()
})

describe('hitungPeriode — filter tanggal lokal (T3-04)', () => {
  it('periode 7 → from = 13 Des (today − 6), to = hari ini (inklusif)', async () => {
    const b = builder({ data: [baris('a', '2026-12-15')], error: null })
    h.from.mockReturnValue(b)

    const hasil = await hitungPeriode(7)

    expect(b.gte).toHaveBeenCalledWith('workout_date', '2026-12-13')
    expect(b.lte).toHaveBeenCalledWith('workout_date', '2026-12-19')
    expect(b.range).toHaveBeenCalledWith(0, HAL_SUMMARY)
    expect(hasil).toMatchObject({
      period: 7,
      sessionCount: 1,
      setCount: 1,
      volume: 100,
      truncated: false,
    })
  })

  it('periode 30 → from = 20 Nov (today − 29)', async () => {
    const b = builder({ data: [], error: null })
    h.from.mockReturnValue(b)

    await hitungPeriode(30)

    expect(b.gte).toHaveBeenCalledWith('workout_date', '2026-11-20')
    expect(b.lte).toHaveBeenCalledWith('workout_date', '2026-12-19')
  })

  it("'all' → TANPA filter tanggal (gt/lte tak dipanggil)", async () => {
    const b = builder({ data: [baris('a', '2020-01-01')], error: null })
    h.from.mockReturnValue(b)

    const hasil = await hitungPeriode('all')

    expect(b.gte).not.toHaveBeenCalled()
    expect(b.lte).not.toHaveBeenCalled()
    expect(hasil.sessionCount).toBe(1)
  })
})

describe('hitungPeriode — pagination klien (T3-04)', () => {
  it("'all' multi-halaman: 501 + 200 baris → 700 total, dua halaman, bukan dipotong", async () => {
    siapkanHalaman([
      { data: banyak(HAL_SUMMARY + 1, '2026-12-18'), error: null }, // 501 → hasMore
      { data: banyak(200, '2026-12-17'), error: null }, // 200 → habis
    ])

    const hasil = await hitungPeriode('all')

    expect(h.from).toHaveBeenCalledTimes(2)
    expect(hasil.sessionCount).toBe(HAL_SUMMARY + 200)
    expect(hasil.volume).toBe((HAL_SUMMARY + 200) * 100)
    expect(hasil.truncated).toBe(false)
    // halaman 2 melanjutkan offset tepat 500
    const rangeKedua = (h.from.mock.results[1].value as { range: ReturnType<typeof vi.fn> })
      .range
    expect(rangeKedua).toHaveBeenCalledWith(HAL_SUMMARY, 2 * HAL_SUMMARY)
  })

  it('cap 10 halaman (5.000) tercapai → truncated true, berhenti di10 halaman', async () => {
    siapkanHalaman(
      Array.from({ length: MAKS_HALAMAN }, () => ({
        data: banyak(HAL_SUMMARY + 1, '2026-12-18'),
        error: null,
      })),
    )

    const hasil = await hitungPeriode('all')

    expect(h.from).toHaveBeenCalledTimes(MAKS_HALAMAN) // tidak halaman ke-11
    expect(hasil.sessionCount).toBe(MAKS_HALAMAN * HAL_SUMMARY)
    expect(hasil.truncated).toBe(true) // UI wajib banner batas §8.4
  })

  it('periode 7 dengan >500 sesi tetap dilanjutkan (tak dipotong diam-diam)', async () => {
    siapkanHalaman([
      { data: banyak(HAL_SUMMARY + 1, '2026-12-18'), error: null },
      { data: banyak(10, '2026-12-18'), error: null },
    ])

    const hasil = await hitungPeriode(7)

    expect(h.from).toHaveBeenCalledTimes(2)
    expect(hasil.sessionCount).toBe(HAL_SUMMARY + 10)
    expect(hasil.truncated).toBe(false)
  })
})

describe('agregasiRingkasan — volume & 0 (T3-04)', () => {
  it('semua sesi bodyweight → volume null (bukan 0)', () => {
    const hasil = agregasiRingkasan([
      {
        id: 'a', name: 'A', workoutDate: '2026-12-18',
        exerciseCount: 1, setCount: 3, volume: null,
        volumeWeightTraining: null, volumeCalisthenics: null,
      },
      {
        id: 'b', name: 'B', workoutDate: '2026-12-17',
        exerciseCount: 2, setCount: 5, volume: null,
        volumeWeightTraining: null, volumeCalisthenics: null,
      },
    ])

    expect(hasil).toEqual({ sessionCount: 2, setCount: 8, volume: null })
  })

  it('campuran (null + bernilai) → jumlahkan yang bernilai saja', () => {
    const hasil = agregasiRingkasan([
      { id: 'a', name: 'A', workoutDate: '2026-12-18', exerciseCount: 1, setCount: 2, volume: 1700, volumeWeightTraining: 1700, volumeCalisthenics: null },
      { id: 'b', name: 'B', workoutDate: '2026-12-17', exerciseCount: 1, setCount: 4, volume: null, volumeWeightTraining: null, volumeCalisthenics: null },
      { id: 'c', name: 'C', workoutDate: '2026-12-16', exerciseCount: 1, setCount: 1, volume: 860, volumeWeightTraining: 860, volumeCalisthenics: null },
    ])

    expect(hasil).toEqual({ sessionCount: 3, setCount: 7, volume: 2560 })
  })

  it('daftar kosong → sessionCount 0, setCount 0 (ditampilkan), volume null', () => {
    expect(agregasiRingkasan([])).toEqual({
      sessionCount: 0,
      setCount: 0,
      volume: null,
    })
  })

  it('0 workout & 0 set tetap angka 0 — bukan null/undefined', () => {
    const hasil = agregasiRingkasan([
      { id: 'a', name: 'A', workoutDate: '2026-12-18', exerciseCount: 0, setCount: 0, volume: null, volumeWeightTraining: null, volumeCalisthenics: null },
    ])
    expect(hasil.sessionCount).toBe(1)
    expect(hasil.setCount).toBe(0) // 0 sah, tetap 0
    expect(hasil.volume).toBeNull()
  })
})

describe('hitungPeriode — error §6.7 (T3-04)', () => {
  it('error Supabase → AppError ramah (pesan mentah tak bocor)', async () => {
    siapkanHalaman([
      { data: null, error: { code: '42501', message: 'permission denied for table workout_sessions' } },
    ])

    const err = await hitungPeriode('all').catch((e: unknown) => e)

    expect(err).toBeInstanceOf(AppError)
    expect(err).toMatchObject({
      code: 'forbidden',
      userMessage: 'Anda tidak memiliki akses ke data ini.',
    })
  })
})
