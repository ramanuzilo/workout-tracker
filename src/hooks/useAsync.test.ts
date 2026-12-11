import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AppError } from '@/lib/errors'
import { useAsync } from './useAsync'

interface Deferred {
  resolve: (value: string) => void
  reject: (reason?: unknown) => void
}

type DeferredFn = (() => Promise<string>) & { pending: Deferred[] }

function deferredFactory(): DeferredFn {
  const pending: Deferred[] = []
  const fn = (): Promise<string> =>
    new Promise<string>((resolve, reject) => {
      pending.push({ resolve, reject })
    })
  return Object.assign(fn, { pending })
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('useAsync — loading', () => {
  it('loading dimulai saat mount', () => {
    const fn = deferredFactory()
    const { result } = renderHook(() => useAsync(fn, []))

    expect(result.current.loading).toBe(true)
    expect(result.current.data).toBeNull()
    expect(result.current.error).toBeNull()
    expect(typeof result.current.refetch).toBe('function')
  })

  it('loading berhenti dan data terisi setelah promise selesai', async () => {
    const fn = deferredFactory()
    const { result } = renderHook(() => useAsync(fn, []))

    await act(async () => {
      fn.pending[0].resolve('hasil')
    })

    expect(result.current.loading).toBe(false)
    expect(result.current.data).toBe('hasil')
    expect(result.current.error).toBeNull()
  })
})

describe('useAsync — refetch', () => {
  it('refetch memicu fetch ulang dan kembali ke loading', async () => {
    let calls = 0
    const fn = async (): Promise<string> => {
      calls += 1
      return `hasil-${calls}`
    }
    const { result } = renderHook(() => useAsync(fn, []))

    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(calls).toBe(1)
    expect(result.current.data).toBe('hasil-1')

    act(() => {
      result.current.refetch()
    })
    expect(result.current.loading).toBe(true)

    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(calls).toBe(2)
    expect(result.current.data).toBe('hasil-2')
  })

  it('mempertahankan data lama selama refetch berjalan', async () => {
    const fn = deferredFactory()
    const { result } = renderHook(() => useAsync(fn, []))

    await act(async () => {
      fn.pending[0].resolve('pertama')
    })
    expect(result.current.data).toBe('pertama')

    act(() => {
      result.current.refetch()
    })

    expect(result.current.loading).toBe(true)
    expect(result.current.data).toBe('pertama')
  })

  it('deps berubah memicu fetch ulang', async () => {
    const { result, rerender } = renderHook(
      ({ n }: { n: number }) => useAsync(async () => `nilai-${n}`, [n]),
      { initialProps: { n: 1 } },
    )

    await waitFor(() => expect(result.current.data).toBe('nilai-1'))

    rerender({ n: 2 })

    await waitFor(() => expect(result.current.data).toBe('nilai-2'))
    expect(result.current.loading).toBe(false)
  })
})

describe('useAsync — race dan unmount', () => {
  it('hasil fetch lama tidak menimpa hasil fetch baru', async () => {
    const fn = deferredFactory()
    const { result } = renderHook(() => useAsync(fn, []))
    expect(fn.pending).toHaveLength(1)

    act(() => {
      result.current.refetch()
    })
    expect(fn.pending).toHaveLength(2)

    // Selesaikan fetch BARU lebih dulu.
    await act(async () => {
      fn.pending[1].resolve('baru')
    })
    expect(result.current.data).toBe('baru')

    // Lalu fetch LAMA selesai — tidak boleh menimpa.
    await act(async () => {
      fn.pending[0].resolve('lama')
    })
    expect(result.current.data).toBe('baru')
    expect(result.current.loading).toBe(false)
  })

  it('setelah unmount, promise yang selesai tidak menulis state', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    const fn = deferredFactory()
    const { result, unmount } = renderHook(() => useAsync(fn, []))

    unmount()

    await act(async () => {
      fn.pending[0].resolve('terlambat')
    })

    expect(result.current.data).toBeNull()
    expect(result.current.loading).toBe(true)
    expect(consoleError).not.toHaveBeenCalled()
    consoleError.mockRestore()
  })

  it('setelah unmount, promise yang gagal tidak menulis state', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    const fn = deferredFactory()
    const { result, unmount } = renderHook(() => useAsync(fn, []))

    unmount()

    await act(async () => {
      fn.pending[0].reject({ code: 'P0001' })
    })

    expect(result.current.error).toBeNull()
    expect(result.current.loading).toBe(true)
    expect(consoleError).not.toHaveBeenCalled()
    consoleError.mockRestore()
  })
})

describe('useAsync — error selalu AppError', () => {
  it('menangkap error Supabase dan memetakannya', async () => {
    const fn = (): Promise<string> => Promise.reject({ code: 'P0001' })
    const { result } = renderHook(() => useAsync(fn, []))

    await waitFor(() => expect(result.current.error).not.toBeNull())

    expect(result.current.error).toBeInstanceOf(AppError)
    expect(result.current.error?.code).toBe('validation')
    expect(result.current.error?.userMessage).toBe('Data workout belum lengkap.')
    expect(result.current.loading).toBe(false)
  })

  it('error apa pun (bukan cuma Supabase) tetap berupa AppError', async () => {
    const fn = (): Promise<string> => Promise.reject(new TypeError('boomb'))
    const { result } = renderHook(() => useAsync(fn, []))

    await waitFor(() => expect(result.current.error).not.toBeNull())

    expect(result.current.error).toBeInstanceOf(AppError)
    expect(result.current.error?.code).toBe('unknown')
    expect(result.current.error?.userMessage).toBe('Terjadi kesalahan. Coba lagi.')
  })

  it('AppError dari lapis API dipertahankan (tidak dipetakan ulang)', async () => {
    // Lapis API (§6.3) sudah melempar AppError final; useAsync wajib
    // mempertahankan kode & pesannya (regresi T2-01).
    const asli = new AppError('forbidden', 'Anda tidak memiliki akses ke data ini.')
    const fn = (): Promise<string> => Promise.reject(asli)
    const { result } = renderHook(() => useAsync(fn, []))

    await waitFor(() => expect(result.current.error).not.toBeNull())

    expect(result.current.error).toBe(asli)
    expect(result.current.error?.code).toBe('forbidden')
  })
})
