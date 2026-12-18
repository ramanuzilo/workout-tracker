// ============================================================
// EVOLTRA — uji hook usePreviousSets (TECH_SPEC.md §8.4,
// backlog T2-20)
//
// Kontrak: `exerciseId = null` → TANPA permintaan (modal tertutup);
// id terisi → RPC dipanggil saat modal dibuka; tanpa riwayat =
// array kosong BUKAN error; error → AppError + refetch (Coba lagi).
// ============================================================

import { renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AppError } from '@/lib/errors'
import type { PreviousSet } from '@/types/domain'

const h = vi.hoisted(() => ({
  riwayat: vi.fn(),
}))

vi.mock('@/features/workouts/api', () => ({
  getPreviousSets: h.riwayat,
}))

import { usePreviousSets } from './usePreviousSets'

const SET: PreviousSet = {
  sessionId: 's-9',
  workoutDate: '2026-12-05',
  setNumber: 1,
  reps: 10,
  weight: 60,
}

beforeEach(() => {
  vi.clearAllMocks()
  h.riwayat.mockResolvedValue([SET])
})

describe('usePreviousSets — §8.4 (T2-20)', () => {
  it('exerciseId null → tanpa permintaan, data [] (modal tertutup)', async () => {
    const { result } = renderHook(() => usePreviousSets(null))

    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(h.riwayat).not.toHaveBeenCalled()
    expect(result.current.data).toEqual([])
    expect(result.current.error).toBeNull()
  })

  it('exerciseId terisi → RPC dipanggil → PreviousSet[]', async () => {
    const { result } = renderHook(() => usePreviousSets('e-bench'))

    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(h.riwayat).toHaveBeenCalledWith('e-bench')
    expect(result.current.data).toEqual([SET])
    expect(result.current.error).toBeNull()
  })

  it('perubahan exerciseId → fetch ulang dengan id baru', async () => {
    const { result, rerender } = renderHook(
      ({ id }: { id: string | null }) => usePreviousSets(id),
      { initialProps: { id: 'e-a' as string | null } },
    )
    await waitFor(() => expect(result.current.data).toEqual([SET]))

    h.riwayat.mockResolvedValue([])
    rerender({ id: 'e-b' })

    await waitFor(() => expect(h.riwayat).toHaveBeenCalledWith('e-b'))
    await waitFor(() => expect(result.current.data).toEqual([]))
    expect(h.riwayat).toHaveBeenCalledTimes(2)
  })

  it('tanpa riwayat → [] BUKAN error (empty state modal §6.5)', async () => {
    h.riwayat.mockResolvedValue([])
    const { result } = renderHook(() => usePreviousSets('e-baru'))

    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.data).toEqual([])
    expect(result.current.error).toBeNull()
  })

  it('error API → AppError di state; refetch mencoba lagi', async () => {
    h.riwayat
      .mockRejectedValueOnce(new AppError('network', 'Koneksi bermasalah.'))
      .mockResolvedValueOnce([SET])
    const { result } = renderHook(() => usePreviousSets('e-bench'))

    await waitFor(() => expect(result.current.error).not.toBeNull())
    expect(result.current.error?.code).toBe('network')

    result.current.refetch()
    await waitFor(() => expect(result.current.error).toBeNull())
    expect(result.current.data).toEqual([SET])
  })
})
