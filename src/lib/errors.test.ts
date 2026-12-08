import { afterEach, describe, expect, it, vi } from 'vitest'
import { AppError, mapSupabaseError, type AppErrorCode } from './errors'

afterEach(() => {
  vi.restoreAllMocks()
})

/** Tabel pemetaan: kode error → (kode AppError, pesan untuk pengguna). */
const mapping: Array<[string, AppErrorCode, string]> = [
  ['P0002', 'not_found', 'Sesi workout tidak ditemukan.'],
  ['PGRST116', 'not_found', 'Data tidak ditemukan atau bukan milik Anda.'],
  ['P0001', 'validation', 'Data workout belum lengkap.'],
  [
    'P0003',
    'validation',
    'Tipe tracking tidak dapat diubah karena exercise sudah dipakai.',
  ],
  ['42501', 'forbidden', 'Anda tidak memiliki akses ke data ini.'],
  ['23505', 'validation', 'Data duplikat. Muat ulang lalu coba lagi.'],
  ['23503', 'validation', 'Data terkait tidak ditemukan atau masih digunakan.'],
  ['22007', 'validation', 'Tanggal tidak valid.'],
  ['22008', 'validation', 'Tanggal tidak valid.'],
  ['23514', 'validation', 'Nilai yang dimasukkan tidak valid.'],
  ['23502', 'validation', 'Nilai yang dimasukkan tidak valid.'],
  ['22P02', 'validation', 'Nilai yang dimasukkan tidak valid.'],
  ['PGRST301', 'auth', 'Sesi Anda berakhir. Silakan login kembali.'],
]

describe('mapSupabaseError — tabel kode → pesan', () => {
  it.each(mapping)('%s → %s', (code, expectedCode, expectedMessage) => {
    const result = mapSupabaseError({ code, message: 'detail mentah' })

    expect(result).toBeInstanceOf(AppError)
    expect(result).toBeInstanceOf(Error)
    expect(result.name).toBe('AppError')
    expect(result.code).toBe(expectedCode)
    expect(result.userMessage).toBe(expectedMessage)
  })
})

describe('mapSupabaseError — auth dan network lewat pesan', () => {
  it('PGRST301 terpetakan ke auth', () => {
    expect(mapSupabaseError({ code: 'PGRST301' }).code).toBe('auth')
  })

  it('pesan berisi jwt terpetakan ke auth', () => {
    const result = mapSupabaseError({ message: 'JWT expired' })
    expect(result.code).toBe('auth')
    expect(result.userMessage).toBe('Sesi Anda berakhir. Silakan login kembali.')
  })

  it('pesan failed to fetch terpetakan ke network', () => {
    const result = mapSupabaseError({ message: 'TypeError: Failed to fetch' })
    expect(result.code).toBe('network')
    expect(result.userMessage).toBe('Koneksi bermasalah. Periksa internet lalu coba lagi.')
  })
})

describe('mapSupabaseError — error yang tidak dikenal', () => {
  it('menjadi pesan umum', () => {
    const result = mapSupabaseError({ code: 'XX999', message: 'boom' })
    expect(result.code).toBe('unknown')
    expect(result.userMessage).toBe('Terjadi kesalahan. Coba lagi.')
  })

  it('tanpa error sama sekali juga menjadi pesan umum', () => {
    expect(mapSupabaseError(undefined).code).toBe('unknown')
    expect(mapSupabaseError(null).code).toBe('unknown')
  })
})

describe('userMessage tidak pernah membocorkan detail teknis', () => {
  const leaking =
    'select * from public.workout_sessions where user_id = ' +
    'ERROR: 42501 permission denied at Object.<anonymous> (/app/src/x.ts:10:5)'

  it('SQL dan stack trace tidak masuk userMessage', () => {
    const raw = { code: 'XX999', message: leaking }
    const result = mapSupabaseError(raw)

    expect(result.userMessage).not.toContain('select')
    expect(result.userMessage).not.toContain('permission denied')
    expect(result.userMessage).not.toContain('.ts:')
    expect(result.userMessage).toBe('Terjadi kesalahan. Coba lagi.')
  })

  it('detail teknis disimpan di cause, bukan di pesan', () => {
    const raw = { code: 'XX999', message: leaking }
    const result = mapSupabaseError(raw)

    expect(result.cause).toBe(raw)
    expect(JSON.stringify(result.cause)).toContain('permission denied')
  })
})

describe('console.error — hanya detail teknis di development', () => {
  it('mencatat error yang tidak dikenal', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const raw = { code: 'XX999', message: 'select * from secret' }

    mapSupabaseError(raw)

    expect(spy).toHaveBeenCalledTimes(1)
    expect(JSON.stringify(spy.mock.calls)).toContain('select * from secret')
  })

  it('tidak mencatat error yang sudah dikenal', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})

    for (const [code] of mapping) mapSupabaseError({ code })

    expect(spy).not.toHaveBeenCalled()
  })
})
