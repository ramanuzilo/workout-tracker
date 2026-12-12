// ============================================================
// EVOLTRA — uji Exercise API (TECH_SPEC.md §6.3, §6.6, §6.7,
// backlog T2-01 + T2-04)
//
// Mock client Supabase: tes memeriksa kontrak query (filter, urutan,
// payload insert/update, pemetaan error) — bukan jaringan. Perilaku
// RLS dua akun & integrasi DB (index unik, trigger, restrict)
// diverifikasi terpisah lewat `npm run test:security` (T1-19, T2-04).
// ============================================================

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AppError } from '@/lib/errors'

// ------------------------------------------------------------
// Mock rantai query Supabase: setiap metode mencatat dirinya lalu
// mengembalikan dirinya sendiri; objek ber-perilaku thenable yang
// mengambil hasil BERIKUTNYA dari antrean — fungsi CRUD menunggu
// beberapa query berurutan (cek nama → insert/update, baca baris →
// cek pemakaian → update).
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
  auth: { getSession: vi.fn() },
  jejak: [] as Jejak[],
  antrean: [] as HasilQuery[],
  siapkan(...hasil: HasilQuery[]): void {
    h.jejak.length = 0
    h.antrean = [...hasil]
    const q: Record<string, unknown> = {}
    for (const metode of [
      'select',
      'order',
      'ilike',
      'eq',
      'insert',
      'update',
      'delete',
      'limit',
      'maybeSingle',
      'single',
    ]) {
      q[metode] = (...args: unknown[]) => {
        h.jejak.push({ metode, args })
        return q
      }
    }
    q.then = (
      onFulfilled?: (v: HasilQuery) => unknown,
      onRejected?: (e: unknown) => unknown,
    ): Promise<unknown> =>
      Promise.resolve(h.antrean.shift() ?? { data: null, error: null }).then(
        onFulfilled,
        onRejected,
      )
    h.dari.mockReturnValue(q)
  },
}))

vi.mock('@/lib/supabase', () => ({
  supabase: { from: h.dari, auth: h.auth },
}))

import { createExercise, deleteExercise, isExerciseUsed, listExercises, PESAN_EXERCISE, updateExercise } from './api'
import type { Exercise, ExerciseInput } from '@/types/domain'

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
  // Sesi login palsu untuk `createExercise` (user_id = auth.uid).
  h.auth.getSession.mockResolvedValue({
    data: { session: { user: { id: 'user-tes' } } },
  })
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

// ------------------------------------------------------------
// CRUD custom exercise (T2-04, §6.3)
// ------------------------------------------------------------

const INPUT = (nama: string, over: Partial<ExerciseInput> = {}): ExerciseInput => ({
  name: nama,
  category: 'weight_training',
  trackingType: 'weighted',
  ...over,
})

const BARIS_CUSTOM = {
  id: 'c1',
  name: 'Cable Fly',
  category: 'weight_training',
  tracking_type: 'weighted',
  is_custom: true,
}

const KINI = {
  id: 'c1',
  name: 'Cable Fly',
  tracking_type: 'weighted',
  is_custom: true,
}

/** Tangkap rejection sebagai nilai agar assertion rapi. */
const tangkap = (janji: Promise<unknown>): Promise<AppError | Exercise> =>
  janji.then(
    (v) => v as Exercise,
    (e: unknown) => e as AppError,
  )

describe('createExercise — §6.3 (T2-04)', () => {
  it('insert menulis user_id = sesi (auth.uid) + is_custom = true, nama di-btrim', async () => {
    h.siapkan(
      { data: [{ id: 'b1', name: 'Bench Press' }], error: null },
      { data: BARIS_CUSTOM, error: null },
    )

    const hasil = await createExercise(INPUT('  Cable Fly  '))

    expect(h.auth.getSession).toHaveBeenCalledTimes(1)
    expect(panggil('insert')[0]?.args[0]).toEqual({
      name: 'Cable Fly',
      category: 'weight_training',
      tracking_type: 'weighted',
      user_id: 'user-tes',
      is_custom: true,
    })
    // select hasil insert memakai kolom §6.6.
    expect(panggil('select')[1]?.args).toEqual([
      'id, name, category, tracking_type, is_custom',
    ])
    expect(hasil).toEqual({
      id: 'c1',
      name: 'Cable Fly',
      category: 'weight_training',
      trackingType: 'weighted',
      isCustom: true,
    })
  })

  it('nama duplikat terhadap BAWAAN (case + spasi) → ditolak sebelum insert', async () => {
    h.siapkan({ data: [{ id: 'b1', name: 'Bench Press' }], error: null })

    const galat = (await tangkap(createExercise(INPUT('  bench press ')))) as AppError

    expect(galat).toBeInstanceOf(AppError)
    expect(galat.code).toBe('validation')
    expect(galat.userMessage).toBe(PESAN_EXERCISE.namaDuplikat)
    expect(panggil('insert')).toHaveLength(0)
  })

  it('nama duplikat terhadap custom lain → ditolak sebelum insert', async () => {
    h.siapkan({ data: [{ id: 'x9', name: ' cable fly ' }], error: null })

    const galat = (await tangkap(createExercise(INPUT('Cable Fly')))) as AppError

    expect(galat.userMessage).toBe(PESAN_EXERCISE.namaDuplikat)
    expect(panggil('insert')).toHaveLength(0)
  })

  it('23505 (balapan) → pesan "Nama exercise sudah ada. Gunakan nama lain."', async () => {
    h.siapkan(
      { data: [], error: null },
      {
        data: null,
        error: {
          code: '23505',
          message: 'duplicate key value violates unique constraint "exercises_custom_name_key"',
        },
      },
    )

    const galat = (await tangkap(createExercise(INPUT('Cable Fly')))) as AppError

    expect(galat.code).toBe('validation')
    expect(galat.userMessage).toBe(PESAN_EXERCISE.namaDuplikat)
    // Detail teknis tidak bocor (§6.7).
    expect(galat.userMessage).not.toMatch(/constraint|duplicate|23505/i)
  })

  it('tanpa sesi login → AppError auth, tanpa insert', async () => {
    h.auth.getSession.mockResolvedValue({ data: { session: null }, error: null })
    h.siapkan({ data: [], error: null })

    const galat = (await tangkap(createExercise(INPUT('Cable Fly')))) as AppError

    expect(galat).toBeInstanceOf(AppError)
    expect(galat.code).toBe('auth')
    expect(panggil('insert')).toHaveLength(0)
  })
})

describe('updateExercise — §6.3 (T2-04)', () => {
  it('update mengirim nama/category/tracking saja (tanpa user_id/is_custom)', async () => {
    h.siapkan(
      { data: KINI, error: null },
      { data: [{ id: 'b1', name: 'Bench Press' }, KINI], error: null },
      { data: [], error: null },
      { data: { ...BARIS_CUSTOM, name: 'Cable Fly II', tracking_type: 'bodyweight' }, error: null },
    )

    const hasil = await updateExercise(
      'c1',
      INPUT('  Cable Fly II  ', { category: 'calisthenics', trackingType: 'bodyweight' }),
    )

    expect(panggil('update')[0]?.args[0]).toEqual({
      name: 'Cable Fly II',
      category: 'calisthenics',
      tracking_type: 'bodyweight',
    })
    // baca baris → cek pemakaian → update; semuanya menyasar id yang sama.
    expect(semuaArgumen('eq')).toEqual([
      ['id', 'c1'],
      ['exercise_id', 'c1'],
      ['id', 'c1'],
    ])
    expect(hasil.name).toBe('Cable Fly II')
    expect(hasil.trackingType).toBe('bodyweight')
  })

  it('nama sendiri (beda kapital/spasi) bukan duplikat', async () => {
    h.siapkan(
      { data: KINI, error: null },
      { data: [{ id: 'c1', name: 'Cable Fly' }], error: null },
      { data: [], error: null },
      { data: BARIS_CUSTOM, error: null },
    )

    const hasil = await updateExercise('c1', INPUT('  cable fly '))

    expect(hasil).toBeInstanceOf(Object)
    expect(panggil('update')).toHaveLength(1)
  })

  it('baris tak terlihat (bawaan / milik orang lain) → not_found, tanpa update', async () => {
    h.siapkan({ data: null, error: null })

    const galat = (await tangkap(updateExercise('bukan milik', INPUT('Baru')))) as AppError

    expect(galat).toBeInstanceOf(AppError)
    expect(galat.code).toBe('not_found')
    expect(galat.userMessage).toBe('Data tidak ditemukan atau bukan milik Anda.')
    expect(panggil('update')).toHaveLength(0)
  })

  it('sudah dipakai + tracking berubah → ditolak, tanpa update', async () => {
    h.siapkan(
      { data: KINI, error: null },
      { data: [{ id: 'c1', name: 'Cable Fly' }], error: null },
      { data: [{ id: 'w1' }], error: null },
    )

    const galat = (await tangkap(
      updateExercise('c1', INPUT('Cable Fly', { trackingType: 'bodyweight' })),
    )) as AppError

    expect(galat.userMessage).toBe(PESAN_EXERCISE.trackingTerkunci)
    expect(panggil('update')).toHaveLength(0)
  })

  it('balapan: trigger DB P0003 → pesan tracking terkunci', async () => {
    h.siapkan(
      { data: KINI, error: null },
      { data: [{ id: 'c1', name: 'Cable Fly' }], error: null },
      { data: [], error: null },
      { data: null, error: { code: 'P0003', message: 'Tracking type locked' } },
    )

    const galat = (await tangkap(updateExercise('c1', INPUT('Cable Fly')))) as AppError

    expect(galat.code).toBe('validation')
    expect(galat.userMessage).toBe(PESAN_EXERCISE.trackingTerkunci)
  })

  it('nama bentrok dengan bawaan → ditolak, tanpa update', async () => {
    h.siapkan(
      { data: KINI, error: null },
      { data: [{ id: 'b1', name: 'Bench Press' }], error: null },
    )

    const galat = (await tangkap(updateExercise('c1', INPUT('bench press')))) as AppError

    expect(galat.userMessage).toBe(PESAN_EXERCISE.namaDuplikat)
    expect(panggil('update')).toHaveLength(0)
  })
})

describe('deleteExercise — §6.3 (T2-04)', () => {
  it('hapus custom milik sendiri → resolusi tanpa nilai', async () => {
    h.siapkan({ data: [{ id: 'c1' }], error: null })

    await expect(deleteExercise('c1')).resolves.toBeUndefined()

    expect(panggil('delete')).toHaveLength(1)
    expect(semuaArgumen('eq')).toEqual([['id', 'c1']])
  })

  it('23503 (masih dipakai sesi) → pesan ramah, bukan error mentah', async () => {
    h.siapkan({
      data: null,
      error: {
        code: '23503',
        message: 'update or delete on table "exercises" violates foreign key constraint',
      },
    })

    const galat = (await tangkap(deleteExercise('c1'))) as AppError

    expect(galat.code).toBe('validation')
    expect(galat.userMessage).toBe(PESAN_EXERCISE.hapusTerpakai)
    expect(galat.userMessage).not.toMatch(/constraint|foreign|23503/i)
  })

  it('bawaan / milik orang lain / sudah terhapus → not_found', async () => {
    h.siapkan({ data: [], error: null })

    const galat = (await tangkap(deleteExercise('bukan milik'))) as AppError

    expect(galat).toBeInstanceOf(AppError)
    expect(galat.code).toBe('not_found')
  })
})

describe('isExerciseUsed — §9.3 (T2-05)', () => {
  it('ada workout_exercises yang mereferensikan → true (limit 1, select id)', async () => {
    h.siapkan({ data: [{ id: 'w1' }], error: null })

    await expect(isExerciseUsed('c1')).resolves.toBe(true)

    expect(panggil('select')[0]?.args).toEqual(['id'])
    expect(semuaArgumen('eq')).toEqual([['exercise_id', 'c1']])
    expect(semuaArgumen('limit')).toEqual([[1]])
  })

  it('tidak ada referensi → false', async () => {
    h.siapkan({ data: [], error: null })

    await expect(isExerciseUsed('c1')).resolves.toBe(false)
  })

  it('error jaringan → AppError (bukan error mentah)', async () => {
    h.siapkan({ data: null, error: { message: 'TypeError: Failed to fetch' } })

    const galat = await isExerciseUsed('c1').catch((e: unknown) => e)

    expect(galat).toBeInstanceOf(AppError)
    expect((galat as AppError).code).toBe('network')
  })
})
