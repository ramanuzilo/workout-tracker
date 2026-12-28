// ============================================================
// EVOLTRA — uji Profile API (TECH_SPEC.md §13.7, backlog T5-01)
//
// Mock client Supabase: tes memeriksa kontrak PANGGILAN RPC
// (`delete_my_data` tanpa argumen) dan pemetaan error (§6.7) —
// bukan jaringan. Perilaku DB (RLS, urutan delete, cascade)
// diverifikasi terpisah lewat `npm run test:security`.
// ============================================================

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AppError } from '@/lib/errors'

const h = vi.hoisted(() => ({
  rpc: vi.fn(),
}))

vi.mock('@/lib/supabase', () => ({
  supabase: { rpc: h.rpc },
}))

import { deleteMyData } from './api'

describe('deleteMyData (T5-01, §13.7)', () => {
  beforeEach(() => {
    h.rpc.mockReset()
  })

  it('memanggil RPC delete_my_data tanpa argumen', async () => {
    h.rpc.mockResolvedValue({ error: null })

    await deleteMyData()

    expect(h.rpc).toHaveBeenCalledTimes(1)
    expect(h.rpc).toHaveBeenCalledWith('delete_my_data')
  })

  it('error RPC → AppError dengan userMessage ramah (pesan mentah tidak bocor)', async () => {
    const mentah = 'permission denied for table workout_sessions'
    h.rpc.mockResolvedValue({ error: { message: mentah, code: '42501' } })

    const tangkapan = await deleteMyData().catch((e: unknown) => e)

    expect(tangkapan).toBeInstanceOf(AppError)
    const err = tangkapan as AppError
    expect(err.userMessage).toBeTruthy()
    expect(err.userMessage).not.toBe(mentah)
  })

  it('jaringan/exception tak terduga → tetap AppError (§6.7)', async () => {
    h.rpc.mockRejectedValue(new TypeError('fetch failed'))

    const tangkapan = await deleteMyData().catch((e: unknown) => e)

    expect(tangkapan).toBeInstanceOf(AppError)
  })

  it('klien injeksi dipakai bila diberikan (pola testability §6.4)', async () => {
    const klienPalsu = { rpc: vi.fn().mockResolvedValue({ error: null }) }

    await deleteMyData(klienPalsu as never)

    expect(klienPalsu.rpc).toHaveBeenCalledWith('delete_my_data')
    expect(h.rpc).not.toHaveBeenCalled()
  })
})
