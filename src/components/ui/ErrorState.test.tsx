import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ErrorState } from './ErrorState'

describe('ErrorState — pesan ramah §11.5', () => {
  it('menampilkan judul default dan pesan dari caller', () => {
    render(<ErrorState message="Data gagal dimuat." />)

    expect(screen.getByRole('heading', { name: 'Gagal memuat data' })).toBeTruthy()
    expect(screen.getByText('Data gagal dimuat.')).toBeTruthy()
  })

  it('mengumumkan lewat role alert', () => {
    render(<ErrorState message="Data gagal dimuat." />)
    expect(screen.getByRole('alert')).toBeTruthy()
  })

  it('menerima judul kustom (mis. sesi berakhir)', () => {
    render(
      <ErrorState title="Sesi berakhir" message="Silakan masuk kembali." onRetry={vi.fn()} />,
    )
    expect(screen.getByRole('heading', { name: 'Sesi berakhir' })).toBeTruthy()
  })

  it('tidak menampilkan detail teknis bila caller tidak mengirimnya', () => {
    render(<ErrorState message="Workout gagal dihapus. Coba lagi." />)
    const alert = screen.getByRole('alert')
    expect(alert.textContent).not.toMatch(/error|stack|sql|http|\d{3}/i)
  })
})

describe('ErrorState — selalu punya jalan keluar §11.1 #2', () => {
  it('onRetry menghasilkan tombol Coba lagi', async () => {
    const user = userEvent.setup()
    const onRetry = vi.fn()
    render(<ErrorState message="Data gagal dimuat." onRetry={onRetry} />)

    const retry = screen.getByRole('button', { name: 'Coba lagi' })
    await user.click(retry)

    expect(onRetry).toHaveBeenCalledTimes(1)
  })

  it('aksi kedua dirender sebagai tombol terpisah (mis. Kembali)', async () => {
    const user = userEvent.setup()
    const onAction = vi.fn()
    render(
      <ErrorState
        message="Workout tidak ditemukan."
        onRetry={vi.fn()}
        action={{ label: 'Kembali ke History', onClick: onAction }}
      />,
    )

    await user.click(screen.getByRole('button', { name: 'Kembali ke History' }))
    expect(onAction).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('button', { name: 'Coba lagi' })).toBeTruthy()
  })

  it('tanpa aksi apa pun, tombol Muat ulang tetap muncul', () => {
    render(<ErrorState message="Terjadi kesalahan." />)
    expect(screen.getByRole('button', { name: 'Muat ulang' })).toBeTruthy()
  })

  it('action tanpa onRetry menjadi aksi utama (primary)', () => {
    render(<ErrorState message="Data gagal dimuat." action={{ label: 'Ke Dashboard', onClick: vi.fn() }} />)

    const cta = screen.getByRole('button', { name: 'Ke Dashboard' })
    expect(cta.className).toContain('bg-primary')
    expect(screen.queryByRole('button', { name: 'Coba lagi' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Muat ulang' })).toBeNull()
  })
})

describe('ErrorState — retrying §11.9', () => {
  it('tombol Coba lagi berubah jadi loading, tidak menghilang', () => {
    render(<ErrorState message="Data gagal dimuat." onRetry={vi.fn()} retrying />)

    const retry = screen.getByRole('button', { name: 'Coba lagi' })
    expect(retry.getAttribute('aria-busy')).toBe('true')
    // Label tetap ada, spinner menumpuk di atasnya (lebar tidak berubah).
    expect(retry.querySelector('svg.animate-spin')).not.toBeNull()
    expect(retry.textContent).toContain('Coba lagi')
  })

  it('klik saat retrying tidak memicu onRetry lagi', () => {
    const onRetry = vi.fn()
    render(<ErrorState message="Data gagal dimuat." onRetry={onRetry} retrying />)

    screen.getByRole('button', { name: 'Coba lagi' }).click()

    expect(onRetry).not.toHaveBeenCalled()
  })
})

describe('ErrorState — tampilan §11.5', () => {
  it('memakai latar danger-soft dari token, bukan warna hardcode', () => {
    render(<ErrorState message="Gagal." onRetry={vi.fn()} />)
    expect(screen.getByRole('alert').className).toContain('bg-danger-soft')
  })

  it('semua tombol berukuran sentuh (44 px)', () => {
    render(
      <ErrorState
        message="Gagal."
        onRetry={vi.fn()}
        action={{ label: 'Tutup', onClick: vi.fn() }}
      />,
    )
    for (const tombol of screen.getAllByRole('button')) {
      expect(tombol.className).toMatch(/min-h-(touch|12)/)
    }
  })
})
