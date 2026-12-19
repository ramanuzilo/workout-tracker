// ============================================================
// EVOLTRA — uji hook useHistory (TECH_SPEC.md §8.4, backlog
// T3-01 + T3-03)
//
// Kontrak: opsi `from`/`to`/`limit`/`offset` diteruskan apa adanya
// ke `listSessions`; hasil → `AsyncState<ListSessionsResult>`;
// perubahan opsi (nilai primitif) memicu fetch ulang; error →
// AppError + `refetch` mencoba lagi. `useSessionCount` memanggil
// `countSessions` TANPA argumen (counter total, deps `[]` — tak
// berubah saat filter halaman berganti).
// ============================================================

import { renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AppError } from '@/lib/errors'

const h = vi.hoisted(() => ({
  listSessions: vi.fn(),
  countSessions: vi.fn(),
}))

vi.mock('@/features/history/api', () => ({
  listSessions: h.listSessions,
  countSessions: h.countSessions,
}))

import { useHistory, useSessionCount } from './useHistory'

const HASIL = {
  items: [
    {
      id: 's-1',
      name: 'Push Day',
      workoutDate: '2026-12-18',
      exerciseCount: 2,
      setCount: 3,
      volume: 1100,
    },
  ],
  hasMore: true,
}

beforeEach(() => {
  vi.clearAllMocks()
  h.listSessions.mockResolvedValue(HASIL)
  h.countSessions.mockResolvedValue(11)
})

describe('useHistory — §8.4 (T3-01)', () => {
  it('memanggil listSessions dengan opsi diteruskan dan mengisi AsyncState', async () => {
    const { result } = renderHook(() =>
      useHistory({ from: '2026-12-01', to: '2026-12-18', limit: 10, offset: 20 }),
    )

    expect(result.current.loading).toBe(true)
    await waitFor(() => expect(result.current.loading).toBe(false))

    expect(h.listSessions).toHaveBeenCalledTimes(1)
    expect(h.listSessions.mock.calls[0][0]).toEqual({
      from: '2026-12-01',
      to: '2026-12-18',
      limit: 10,
      offset: 20,
    })
    expect(result.current.data).toEqual(HASIL)
    expect(result.current.error).toBeNull()
  })

  it('tanpa opsi → default object diteruskan (limit default di API §6.6)', async () => {
    const { result } = renderHook(() => useHistory())

    await waitFor(() => expect(result.current.loading).toBe(false))

    expect(h.listSessions).toHaveBeenCalledWith({
      from: undefined,
      to: undefined,
      limit: undefined,
      offset: undefined,
    })
    expect(result.current.data?.hasMore).toBe(true)
  })

  it('perubahan offset (paginasi) → fetch ulang, hasil terbaru menang', async () => {
    h.listSessions
      .mockResolvedValueOnce(HASIL)
      .mockResolvedValueOnce({ items: [], hasMore: false })

    const { result, rerender } = renderHook(
      ({ offset }: { offset: number }) => useHistory({ offset }),
      { initialProps: { offset: 0 } },
    )
    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.data?.hasMore).toBe(true)

    rerender({ offset: 30 })

    await waitFor(() => expect(h.listSessions).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(result.current.data?.hasMore).toBe(false))
    expect(h.listSessions.mock.calls[1][0]).toMatchObject({ offset: 30 })
  })

  it('identitas objek options baru tiap render TIDAK memicu fetch ulang', async () => {
    const { rerender } = renderHook(() => useHistory({ from: '2026-12-01' }))

    await waitFor(() => expect(h.listSessions).toHaveBeenCalledTimes(1))
    rerender()
    rerender()

    expect(h.listSessions).toHaveBeenCalledTimes(1)
  })

  it('error API → AppError di state; refetch mencoba lagi', async () => {
    h.listSessions
      .mockRejectedValueOnce(new AppError('network', 'Koneksi bermasalah.'))
      .mockResolvedValueOnce(HASIL)
    const { result } = renderHook(() => useHistory())

    await waitFor(() => expect(result.current.error).not.toBeNull())
    expect(result.current.error?.code).toBe('network')

    result.current.refetch()
    await waitFor(() => expect(result.current.error).toBeNull())
    expect(result.current.data).toEqual(HASIL)
  })
})

describe('useSessionCount — counter total (T3-03)', () => {
  it('memanggil countSessions tanpa argumen → AsyncState<number>', async () => {
    const { result } = renderHook(() => useSessionCount())

    expect(result.current.loading).toBe(true)
    await waitFor(() => expect(result.current.loading).toBe(false))

    expect(h.countSessions).toHaveBeenCalledTimes(1)
    expect(h.countSessions).toHaveBeenCalledWith()
    expect(result.current.data).toBe(11)
    expect(result.current.error).toBeNull()
  })

  it('deps []: render ulang TIDAK memicu fetch counter ulang', async () => {
    const { rerender } = renderHook(() => useSessionCount())

    await waitFor(() => expect(h.countSessions).toHaveBeenCalledTimes(1))
    rerender()
    rerender()

    expect(h.countSessions).toHaveBeenCalledTimes(1)
  })

  it('error API → AppError; refetch mencoba lagi', async () => {
    h.countSessions
      .mockRejectedValueOnce(new AppError('network', 'Koneksi bermasalah.'))
      .mockResolvedValueOnce(7)
    const { result } = renderHook(() => useSessionCount())

    await waitFor(() => expect(result.current.error).not.toBeNull())
    expect(result.current.error?.code).toBe('network')

    result.current.refetch()
    await waitFor(() => expect(result.current.data).toBe(7))
    expect(result.current.error).toBeNull()
  })
})
