// ============================================================
// EVOLTRA — uji History API (TECH_SPEC.md §6.6, §6.7, backlog
// T3-01 + T3-03)
//
// Mock client Supabase: tes memeriksa kontrak PANGGILAN query
// (select ringan §6.6, urut workout_date desc → created_at desc,
// range offset..offset+limit, filter ISO) dan hasil agregasi client
// (exerciseCount, setCount, volume null tanpa external load,
// hasMore + baris ekstra dibuang) serta `countSessions` (head +
// count exact — counter total tanpa filter, T3-03). Perilaku RLS
// diverifikasi terpisah lewat `npm run test:security`.
// ============================================================

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AppError } from '@/lib/errors'

const h = vi.hoisted(() => ({
  from: vi.fn(),
}))

vi.mock('@/lib/supabase', () => ({
  supabase: { from: h.from },
}))

import { countSessions, listSessions } from './api'

interface Hasil {
  data: unknown
  error: unknown
  /** Hanya untuk `countSessions` (PostgREST mengembalikan `count`). */
  count?: number | null
}

/**
 * Chain builder thenable untuk query `listSessions`:
 * `from().select().order().order().range()[.gte/.lte]` lalu `await`.
 */
function builderList(hasil: Hasil) {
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
  h.from.mockReturnValue(b)
  return b
}

/** Baris nested §6.6 — 1 exercise, 2 set loaded (1.100 kg). */
function baris(id: string, workoutDate: string) {
  return {
    id,
    name: `Sesi ${id}`,
    workout_date: workoutDate,
    workout_exercises: [
      { workout_sets: [{ reps: 10, weight: 60 }, { reps: 8, weight: 62.5 }] },
    ],
  }
}

beforeEach(() => {
  vi.clearAllMocks()
  builderList({ data: [baris('a', '2026-12-18')], error: null })
})

describe('listSessions — query §6.6 (T3-01)', () => {
  it('select ringan + urut workout_date desc → created_at desc + range default 0..30', async () => {
    const b = builderList({ data: [baris('a', '2026-12-18')], error: null })

    const hasil = await listSessions()

    expect(h.from).toHaveBeenCalledWith('workout_sessions')
    expect(b.select).toHaveBeenCalledWith(
      'id, name, workout_date, workout_exercises(exercises(category), workout_sets(reps, weight))',
    )
    expect(b.order.mock.calls).toEqual([
      ['workout_date', { ascending: false }],
      ['created_at', { ascending: false }],
    ])
    // ambil limit + 1 baris: range(offset, offset + limit) inklusif
    expect(b.range).toHaveBeenCalledWith(0, 30)
    // tanpa filter tanggal → tanpa gte/lte
    expect(b.gte).not.toHaveBeenCalled()
    expect(b.lte).not.toHaveBeenCalled()
    expect(hasil.hasMore).toBe(false)
    expect(hasil.items).toHaveLength(1)
  })

  it('filter tanggal: from/to dikirim sebagai string ISO langsung', async () => {
    const b = builderList({ data: [], error: null })

    await listSessions({ from: '2026-12-01', to: '2026-12-18' })

    expect(b.gte).toHaveBeenCalledWith('workout_date', '2026-12-01')
    expect(b.lte).toHaveBeenCalledWith('workout_date', '2026-12-18')
    // default limit tetap 30 walau filter aktif
    expect(b.range).toHaveBeenCalledWith(0, 30)
  })

  it('limit/offset custom → range(offset, offset + limit)', async () => {
    const b = builderList({ data: [], error: null })

    await listSessions({ limit: 10, offset: 20 })

    expect(b.range).toHaveBeenCalledWith(20, 30)
  })

  it('TANPA filter user_id — pembatasan milik pemakai diserahkan ke RLS (§6.2)', async () => {
    const b = builderList({ data: [], error: null })

    await listSessions()

    expect(b.eq).not.toHaveBeenCalled()
    expect(JSON.stringify(b.select.mock.calls)).not.toContain('user_id')
  })
})

describe('listSessions — hasMore + baris ekstra (T3-01)', () => {
  it('31 baris hasil → hasMore true, hanya 30 baris dikembalikan', async () => {
    const rows = Array.from({ length: 31 }, (_, i) =>
      baris(`s-${i}`, '2026-12-18'),
    )
    builderList({ data: rows, error: null })

    const hasil = await listSessions()

    expect(hasil.hasMore).toBe(true)
    expect(hasil.items).toHaveLength(30)
    // baris ke-31 (pengindik halaman berikutnya) tidak sampai ke UI
    expect(hasil.items.map((s) => s.id)).not.toContain('s-30')
    expect(hasil.items[29].id).toBe('s-29')
  })

  it('pas 30 baris → hasMore false (tidak ada halaman berikutnya)', async () => {
    const rows = Array.from({ length: 30 }, (_, i) =>
      baris(`s-${i}`, '2026-12-18'),
    )
    builderList({ data: rows, error: null })

    const hasil = await listSessions()

    expect(hasil.hasMore).toBe(false)
    expect(hasil.items).toHaveLength(30)
  })

  it('offset di halaman terakhir: < limit baris → hasMore false', async () => {
    builderList({ data: [baris('s-30', '2026-12-18')], error: null })

    const hasil = await listSessions({ offset: 30 })

    expect(hasil.hasMore).toBe(false)
    expect(hasil.items).toHaveLength(1)
  })
})

describe('listSessions — agregasi client §7 (T3-01)', () => {
  it('exerciseCount, setCount, volume dihitung dari nested rows', async () => {
    builderList({
      data: [
        {
          id: 'mix',
          name: 'Mix',
          workout_date: '2026-12-18',
          workout_exercises: [
            // loaded: 10×60 + 8×62,5 = 1.100 kg
            { workout_sets: [{ reps: 10, weight: 60 }, { reps: 8, weight: 62.5 }] },
            // bodyweight: 12×0 → tidak menambah volume
            { workout_sets: [{ reps: 12, weight: 0 }] },
            // weighted_bodyweight: 5×20 = 100 kg
            { workout_sets: [{ reps: 5, weight: 20 }] },
          ],
        },
      ],
      error: null,
    })

    const hasil = await listSessions()

    expect(hasil.items[0]).toMatchObject({
      id: 'mix',
      workoutDate: '2026-12-18',
      exerciseCount: 3,
      setCount: 4,
      volume: 1200,
    })
  })

  it('volume null bila tidak ada external load (§7.1 — null ≠ 0)', async () => {
    builderList({
      data: [
        {
          id: 'bw',
          name: 'Bodyweight Only',
          workout_date: '2026-12-18',
          workout_exercises: [
            { workout_sets: [{ reps: 15, weight: 0 }, { reps: 10, weight: 0 }] },
          ],
        },
      ],
      error: null,
    })

    const hasil = await listSessions()

    expect(hasil.items[0].volume).toBeNull()
    expect(hasil.items[0].exerciseCount).toBe(1)
    expect(hasil.items[0].setCount).toBe(2)
    // Tanpa load → kedua kategori null (grafik Dashboard, revisi 24 Des).
    expect(hasil.items[0].volumeWeightTraining).toBeNull()
    expect(hasil.items[0].volumeCalisthenics).toBeNull()
  })

  it('volume terpecah per kategori exercise (revisi 24 Des 2026 — grafik)', async () => {
    builderList({
      data: [
        {
          id: 'campur',
          name: 'Campur',
          workout_date: '2026-12-18',
          workout_exercises: [
            // weight training: 10×60 = 600 kg
            { exercises: { category: 'weight_training' }, workout_sets: [{ reps: 10, weight: 60 }] },
            // calisthenics ber-beban tambahan: 5×20 = 100 kg
            { exercises: { category: 'calisthenics' }, workout_sets: [{ reps: 5, weight: 20 }] },
            // calisthenics murni → tidak menambah volume kategori
            {
              exercises: { category: 'calisthenics' },
              workout_sets: [{ reps: 12, weight: 0 }],
            },
          ],
        },
      ],
      error: null,
    })

    const hasil = await listSessions()

    expect(hasil.items[0]).toMatchObject({
      volume: 700,
      volumeWeightTraining: 600,
      volumeCalisthenics: 100,
    })
  })

  it('kategori embed hilang (baris lama) → fallback weight_training', async () => {
    builderList({
      data: [
        {
          id: 'lama',
          name: 'Lama',
          workout_date: '2026-12-18',
          workout_exercises: [{ workout_sets: [{ reps: 10, weight: 60 }] }],
        },
      ],
      error: null,
    })

    const hasil = await listSessions()

    expect(hasil.items[0].volumeWeightTraining).toBe(600)
    expect(hasil.items[0].volumeCalisthenics).toBeNull()
  })

  it('exercise tanpa set / workout_exercises kosong → count 0, volume null', async () => {
    builderList({
      data: [
        { id: 'x', name: 'X', workout_date: '2026-12-18', workout_exercises: [] },
      ],
      error: null,
    })

    const hasil = await listSessions()

    expect(hasil.items[0]).toMatchObject({
      exerciseCount: 0,
      setCount: 0,
      volume: null,
    })
  })
})

describe('listSessions — error §6.7 (T3-01)', () => {
  it('error Supabase → AppError (pesan ramah, tanpa pesan mentah)', async () => {
    builderList({
      data: null,
      error: { code: '42501', message: 'permission denied for table workout_sessions' },
    })

    const err = await listSessions().catch((e: unknown) => e)

    expect(err).toBeInstanceOf(AppError)
    expect(err).toMatchObject({
      code: 'forbidden',
      userMessage: 'Anda tidak memiliki akses ke data ini.',
    })
  })

  it('error tak dikenal → AppError ramah (default §6.7)', async () => {
    builderList({ data: null, error: { message: 'something odd' } })

    const err = await listSessions().catch((e: unknown) => e)

    expect(err).toBeInstanceOf(AppError)
    expect(String((err as AppError).userMessage)).not.toContain('something odd')
  })

  it('data null tanpa error → kembalikan kosong (bukan crash)', async () => {
    builderList({ data: null, error: null })

    const hasil = await listSessions()

    expect(hasil).toEqual({ items: [], hasMore: false })
  })
})

describe('countSessions — counter total tanpa filter (T3-03)', () => {
  it('select head + count exact pada kolom id → jumlah total', async () => {
    const b = builderList({ data: null, error: null, count: 11 })

    const n = await countSessions()

    expect(h.from).toHaveBeenCalledWith('workout_sessions')
    // head + count exact: hanya baris hitungan yang dikirim
    expect(b.select).toHaveBeenCalledWith('id', { count: 'exact', head: true })
    // query ringan: tanpa urut, tanpa pagination, tanpa filter tanggal
    expect(b.order).not.toHaveBeenCalled()
    expect(b.range).not.toHaveBeenCalled()
    expect(b.gte).not.toHaveBeenCalled()
    expect(b.lte).not.toHaveBeenCalled()
    expect(n).toBe(11)
  })

  it('TANPA filter user_id — pembatasan milik pemakai diserahkan ke RLS (§6.2)', async () => {
    const b = builderList({ data: null, error: null, count: 5 })

    await countSessions()

    expect(b.eq).not.toHaveBeenCalled()
    expect(JSON.stringify(b.select.mock.calls)).not.toContain('user_id')
  })

  it('count null → 0 (bukan crash / NaN)', async () => {
    builderList({ data: null, error: null, count: null })

    expect(await countSessions()).toBe(0)
  })

  it('error Supabase → AppError ramah (§6.7, pesan mentah tak bocor)', async () => {
    builderList({
      data: null,
      error: { code: '42501', message: 'permission denied for table workout_sessions' },
    })

    const err = await countSessions().catch((e: unknown) => e)

    expect(err).toBeInstanceOf(AppError)
    expect(err).toMatchObject({
      code: 'forbidden',
      userMessage: 'Anda tidak memiliki akses ke data ini.',
    })
  })
})
