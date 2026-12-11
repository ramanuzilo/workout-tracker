// ============================================================
// EVOLTRA — uji Exercise API `listExercises` (TECH_SPEC.md §6.3,
// §6.6, backlog T2-01)
//
// Mock client Supabase: tes memeriksa kontrak query (filter, urutan,
// pemetaan tipe, error) — bukan jaringan. Perilaku RLS dua akun
// diverifikasi terpisah lewat `npm run test:security` (T1-19).
// ============================================================

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AppError } from '@/lib/errors'

// ------------------------------------------------------------
// Mock rantai query Supabase: setiap metode mencatat dirinya lalu
// mengembalikan dirinya sendiri; objek ber-perilaku thenable agar
// `await query` selesai dengan hasil yang diset tes.
// ------------------------------------------------------------

interface HasilQuery {
  data?: unknown
  error?: unknown
}

interface Jejak {
  metode: string
  args: unknown[]
}

const h = vi.hoisted(() => ({
  dari: vi.fn(),
  jejak: [] as Jejak[],
  siapkan(hasil: HasilQuery): void {
    h.jejak.length = 0
    const q: Record<string, unknown> = {}
    for (const metode of ['select', 'order', 'ilike', 'eq']) {
      q[metode] = (...args: unknown[]) => {
        h.jejak.push({ metode, args })
        return q
      }
    }
    q.then = (
      onFulfilled?: (v: HasilQuery) => unknown,
      onRejected?: (e: unknown) => unknown,
    ): Promise<unknown> => Promise.resolve(hasil).then(onFulfilled, onRejected)
    h.dari.mockReturnValue(q)
  },
}))

vi.mock('@/lib/supabase', () => ({
  supabase: { from: h.dari },
}))

import { listExercises } from './api'

const BARIS = [
  {
    id: 'e1',
    name: 'Bench Press',
    category: 'weight_training',
    tracking_type: 'weighted',
    is_custom: false,
  },
  {
    id: 'e2',
    name: 'Dips',
    category: 'calisthenics',
    tracking_type: 'bodyweight',
    is_custom: true,
  },
]

const panggil = (metode: string): Jejak[] => h.jejak.filter((j) => j.metode === metode)
const argumen = (metode: string): unknown[] | undefined => panggil(metode)[0]?.args
/** Semua argumen per pemanggilan metode, berurutan — untuk eq berulang. */
const semuaArgumen = (metode: string): unknown[][] => panggil(metode).map((j) => j.args)

beforeEach(() => {
  vi.clearAllMocks()
  h.siapkan({ data: BARIS, error: null })
})

describe('listExercises — query & kontrak §6.6', () => {
  it('select kolom §6.6 dan urut nama A–Z', async () => {
    await listExercises()

    expect(argumen('select')).toEqual(['id, name, category, tracking_type, is_custom'])
    expect(argumen('order')).toEqual(['name', { ascending: true }])
  })

  it('memetakan snake_case ke tipe domain (Exercise)', async () => {
    const hasil = await listExercises()

    expect(hasil).toEqual([
      {
        id: 'e1',
        name: 'Bench Press',
        category: 'weight_training',
        trackingType: 'weighted',
        isCustom: false,
      },
      {
        id: 'e2',
        name: 'Dips',
        category: 'calisthenics',
        trackingType: 'bodyweight',
        isCustom: true,
      },
    ])
  })

  it('search → ilike `%<kata>%` (case-insensitive di server)', async () => {
    await listExercises({ search: 'bench' })

    expect(argumen('ilike')).toEqual(['name', '%bench%'])
  })

  it('search kosong atau hanya spasi → tanpa ilike', async () => {
    await listExercises({ search: '   ' })

    expect(panggil('ilike')).toHaveLength(0)
  })

  it('category → eq pada kolom category', async () => {
    await listExercises({ category: 'calisthenics' })

    expect(argumen('eq')).toEqual(['category', 'calisthenics'])
  })

  it('ownership builtin → eq is_custom = false', async () => {
    await listExercises({ ownership: 'builtin' })

    expect(semuaArgumen('eq')).toEqual([['is_custom', false]])
  })

  it('ownership custom → eq is_custom = true', async () => {
    await listExercises({ ownership: 'custom' })

    expect(semuaArgumen('eq')).toEqual([['is_custom', true]])
  })

  it('ownership all (default) → tanpa filter is_custom', async () => {
    await listExercises({ ownership: 'all' })

    expect(panggil('eq')).toHaveLength(0)
  })

  it('filter kumulatif: search + category + ownership bersamaan', async () => {
    await listExercises({ search: 'dip', category: 'calisthenics', ownership: 'custom' })

    expect(argumen('ilike')).toEqual(['name', '%dip%'])
    expect(semuaArgumen('eq')).toEqual([
      ['category', 'calisthenics'],
      ['is_custom', true],
    ])
  })

  it('TIDAK PERNAH menyertakan user_id di query (RLS yang membatasi §6.6)', async () => {
    await listExercises({ search: 'x', category: 'weight_training', ownership: 'custom' })

    for (const j of h.jejak) {
      const kolomSelect = j.metode === 'select' ? String(j.args[0]) : ''
      expect(kolomSelect).not.toContain('user_id')
      if (j.metode === 'eq' || j.metode === 'ilike') {
        expect(j.args[0]).not.toBe('user_id')
      }
    }
  })

  it('data null (tanpa baris) → array kosong, bukan error', async () => {
    h.siapkan({ data: null, error: null })

    await expect(listExercises()).resolves.toEqual([])
  })
})

describe('listExercises — error → AppError §6.7', () => {
  it('error PostgREST → melempar AppError dengan pesan ramah', async () => {
    h.siapkan({
      data: null,
      error: { code: '42501', message: 'new row violates row-level security policy' },
    })

    const galat = await listExercises().catch((e: unknown) => e)

    expect(galat).toBeInstanceOf(AppError)
    expect((galat as AppError).code).toBe('forbidden')
    expect((galat as AppError).userMessage).toBe('Anda tidak memiliki akses ke data ini.')
    // Detail teknis tidak pernah bocor ke userMessage (§6.7).
    expect((galat as AppError).userMessage).not.toMatch(/row-level|policy|42501/i)
  })

  it('error jaringan → AppError network', async () => {
    h.siapkan({ data: null, error: { message: 'TypeError: Failed to fetch' } })

    const galat = await listExercises().catch((e: unknown) => e)

    expect(galat).toBeInstanceOf(AppError)
    expect((galat as AppError).code).toBe('network')
  })
})
