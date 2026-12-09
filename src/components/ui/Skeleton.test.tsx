import { act, render, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  SKELETON_DELAY_MS,
  Skeleton,
  SkeletonCard,
  SkeletonList,
  SkeletonText,
  useSkeletonVisible,
} from './Skeleton'

afterEach(() => {
  vi.useRealTimers()
})

describe('useSkeletonVisible — jeda ±300 ms §11.3', () => {
  it('default delay 300 ms sesuai spec', () => {
    expect(SKELETON_DELAY_MS).toBe(300)
  })

  it('belum tampil saat baru mulai loading', () => {
    vi.useFakeTimers()
    const { result } = renderHook(({ loading }) => useSkeletonVisible(loading), {
      initialProps: { loading: true },
    })

    expect(result.current).toBe(false)
  })

  it('tampil tepat setelah 300 ms loading terus-menerus', () => {
    vi.useFakeTimers()
    const { result } = renderHook(({ loading }) => useSkeletonVisible(loading), {
      initialProps: { loading: true },
    })

    act(() => {
      vi.advanceTimersByTime(299)
    })
    expect(result.current).toBe(false)

    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(result.current).toBe(true)
  })

  it('respons cepat (<300 ms) tidak pernah menampilkan skeleton — tanpa kedip', () => {
    vi.useFakeTimers()
    const { result, rerender } = renderHook(({ loading }) => useSkeletonVisible(loading), {
      initialProps: { loading: true },
    })

    act(() => {
      vi.advanceTimersByTime(100)
    })
    rerender({ loading: false })

    // Lewati jauh melewati delay: skeleton tidak boleh muncul kemudian.
    act(() => {
      vi.advanceTimersByTime(1000)
    })
    expect(result.current).toBe(false)
  })

  it('kembali false saat loading selesai', () => {
    vi.useFakeTimers()
    const { result, rerender } = renderHook(({ loading }) => useSkeletonVisible(loading), {
      initialProps: { loading: true },
    })

    act(() => {
      vi.advanceTimersByTime(300)
    })
    expect(result.current).toBe(true)

    rerender({ loading: false })
    expect(result.current).toBe(false)
  })

  it('loading berulang menunggu delay penuh lagi', () => {
    vi.useFakeTimers()
    const { result, rerender } = renderHook(({ loading }) => useSkeletonVisible(loading), {
      initialProps: { loading: false },
    })

    rerender({ loading: true })
    act(() => {
      vi.advanceTimersByTime(299)
    })
    expect(result.current).toBe(false)
    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(result.current).toBe(true)
  })
})

describe('Skeleton — visual', () => {
  it('blok dasar dekoratif (aria-hidden) dengan animate-pulse', () => {
    const { container } = render(<Skeleton className="h-4 w-40" />)

    const el = container.querySelector('span')
    expect(el).not.toBeNull()
    expect(el?.getAttribute('aria-hidden')).toBe('true')
    expect(el?.className).toContain('animate-pulse')
    expect(el?.className).toContain('bg-line') // token, bukan warna hardcode
    expect(el?.className).toContain('h-4')
  })

  it('tidak berkedip cepat: animate-pulse memakai durasi bawaan 2 dtk', () => {
    const { container } = render(<Skeleton className="h-4" />)
    // Class bawaan Tailwind pulse; durasi dikontrol lewat keyframes
    // default, bukan animasi custom yang cepat.
    expect(container.querySelector('.animate-pulse')).not.toBeNull()
    expect(container.innerHTML).not.toMatch(/animation-duration/i)
  })
})

describe('SkeletonText', () => {
  it('tidak dirender sebelum delay', () => {
    vi.useFakeTimers()
    render(<SkeletonText loading />)

    expect(document.querySelector('.animate-pulse')).toBeNull()
  })

  it('muncul setelah delay dan memuat jumlah baris sesuai prop', () => {
    vi.useFakeTimers()
    const { container } = render(<SkeletonText loading lines={3} />)

    act(() => {
      vi.advanceTimersByTime(SKELETON_DELAY_MS)
    })

    const baris = container.querySelectorAll('.animate-pulse')
    expect(baris).toHaveLength(3)
    // Baris terakhir lebih pendek — meniru teks alami.
    expect(baris[2].className).toContain('w-2/3')
    expect(container.firstElementChild?.getAttribute('aria-hidden')).toBe('true')
  })

  it('hilang saat loading selesai', () => {
    vi.useFakeTimers()
    const { container, rerender } = render(<SkeletonText loading />)

    act(() => {
      vi.advanceTimersByTime(SKELETON_DELAY_MS)
    })
    expect(container.querySelectorAll('.animate-pulse')).toHaveLength(3)

    rerender(<SkeletonText loading={false} />)
    expect(container.querySelector('.animate-pulse')).toBeNull()
  })
})

describe('SkeletonCard & SkeletonList — bentuk konten final §11.3', () => {
  it('kartu meniru judul + dua baris (bukan kotak polos)', () => {
    vi.useFakeTimers()
    const { container } = render(<SkeletonCard loading />)

    act(() => {
      vi.advanceTimersByTime(SKELETON_DELAY_MS)
    })

    const dalam = container.querySelectorAll('.animate-pulse')
    expect(dalam).toHaveLength(3)
    expect(container.firstElementChild?.className).toContain('rounded-card')
  })

  it('daftar merender 3–5 kartu (default 4) setelah satu delay', () => {
    vi.useFakeTimers()
    const { container } = render(<SkeletonList loading count={4} />)

    expect(container.querySelector('.animate-pulse')).toBeNull()

    act(() => {
      vi.advanceTimersByTime(SKELETON_DELAY_MS)
    })

    // Satu delay untuk seluruh daftar — bukan delay per kartu.
    const kartu = container.children[0]?.children
    expect(kartu).toHaveLength(4)
    expect(container.firstElementChild?.getAttribute('aria-hidden')).toBe('true')
  })

  it('tanpa gate ganda: kartu di dalam daftar langsung terisi', () => {
    vi.useFakeTimers()
    const { container } = render(<SkeletonList loading count={3} />)

    act(() => {
      vi.advanceTimersByTime(SKELETON_DELAY_MS)
    })

    // Tidak ada jeda tambahan300 ms per kartu — semua sudah terisi.
    const kartu = Array.from(container.children[0]?.children ?? [])
    expect(kartu).toHaveLength(3)
    for (const k of kartu) {
      expect(k.querySelectorAll('.animate-pulse').length).toBeGreaterThan(0)
    }
  })
})
