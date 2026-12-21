// ============================================================
// EVOLTRA — uji useBannerRetry (UI_UX_SPEC.md §11.9, backlog T3-08)
//
// Mengunci empat perilaku: (1) pesan error bertahan selama retry
// (tombol tidak menghilang); (2) retry sukses → pesan hilang;
// (3) gagal ulang → pesan baru menggantikan; (4) konteks fetch
// berubah → pesan lama gugur (tidak membawa error konteks lama).
// ============================================================

import { renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { AppError } from '@/lib/errors'
import type { AsyncState } from './useAsync'
import { useBannerRetry } from './useBannerRetry'

function state(
  over: Partial<AsyncState<string>> = {},
): AsyncState<string> {
  return { data: null, loading: true, error: null, refetch: vi.fn(), ...over }
}

function pasang(awal: AsyncState<string>, konteks: unknown = 'k1') {
  return renderHook(
    ({ s, k }: { s: AsyncState<string>; k: unknown }) => useBannerRetry(s, k),
    { initialProps: { s: awal, k: konteks } },
  )
}

const ERR = new AppError('network', 'Koneksi bermasalah.')

describe('useBannerRetry — tampilan dasar', () => {
  it('error segar tampil dengan retry dan tanpa loading', () => {
    const s = state({ loading: false, error: ERR })
    const { result } = pasang(s)

    expect(result.current.error).toBe(ERR)
    expect(result.current.loading).toBe(false)

    result.current.retry()
    expect(s.refetch).toHaveBeenCalledTimes(1)
  })

  it('tanpa error → tidak ada apa pun (tidak memunculkan pesan palsu)', () => {
    const { result } = pasang(state({ loading: false }))
    expect(result.current.error).toBeNull()
    expect(result.current.loading).toBe(false)
  })
})

describe('useBannerRetry — bertahan selama retry (§11.9)', () => {
  it('refetch menghapus error di useAsync, tapi pesan TETAP tampil + loading', () => {
    const { result, rerender } = pasang(state({ loading: false, error: ERR }))

    // Klik Coba lagi → useAsync masuk loading dan menghapus error.
    rerender({ s: state({ loading: true, error: null }), k: 'k1' })

    expect(result.current.error).toBe(ERR) // pesan tidak hilang
    expect(result.current.loading).toBe(true) // tombol menampilkan spinner
  })

  it('retry sukses → pesan hilang', () => {
    const { result, rerender } = pasang(state({ loading: false, error: ERR }))
    rerender({ s: state({ loading: true, error: null }), k: 'k1' })
    expect(result.current.error).toBe(ERR)

    // Sukses: loading selesai tanpa error.
    rerender({ s: state({ loading: false, data: 'ok' }), k: 'k1' })
    expect(result.current.error).toBeNull()
    expect(result.current.loading).toBe(false)
  })

  it('gagal ulang → pesan BARU menggantikan pesan lama', () => {
    const { result, rerender } = pasang(state({ loading: false, error: ERR }))
    rerender({ s: state({ loading: true, error: null }), k: 'k1' })

    const baru = new AppError('network', 'Data gagal dimuat.')
    rerender({ s: state({ loading: false, error: baru }), k: 'k1' })

    expect(result.current.error).toBe(baru)
    expect(result.current.loading).toBe(false)
  })
})

describe('useBannerRetry — konteks berubah (§11.8)', () => {
  it('pesan retry lama GUGUR saat konteks fetch berganti', () => {
    const { result, rerender } = pasang(state({ loading: false, error: ERR }))
    rerender({ s: state({ loading: true, error: null }), k: 'k1' })
    expect(result.current.error).toBe(ERR)

    // Ganti filter/periode/exercise → konteks baru, sedang memuat.
    rerender({ s: state({ loading: true, error: null }), k: 'k2' })
    expect(result.current.error).toBeNull()
    expect(result.current.loading).toBe(false)
  })

  it('error konteks BARU tetap tersimpan untuk retry-nya sendiri', () => {
    const { result, rerender } = pasang(state({ loading: false, error: ERR }))
    rerender({ s: state({ loading: true, error: null }), k: 'k2' })
    expect(result.current.error).toBeNull()

    // Konteks baru gagal → pesan barunya tampil.
    const baru = new AppError('not_found', 'Data tidak ditemukan.')
    rerender({ s: state({ loading: false, error: baru }), k: 'k2' })
    expect(result.current.error).toBe(baru)

    // Retry konteks baru: pesan barunya yang bertahan, bukan yang lama.
    rerender({ s: state({ loading: true, error: null }), k: 'k2' })
    expect(result.current.error).toBe(baru)
    expect(result.current.loading).toBe(true)
  })
})
