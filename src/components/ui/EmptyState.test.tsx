import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { EmptyState } from './EmptyState'

describe('EmptyState — anatomi §7.7', () => {
  it('punya judul dan penjelasan', () => {
    render(
      <EmptyState
        title="Belum ada workout"
        description="Catat latihan pertama Anda untuk melihat ringkasan dan progres."
      />,
    )

    expect(
      screen.getByRole('heading', { name: 'Belum ada workout' }),
    ).toBeTruthy()
    expect(
      screen.getByText('Catat latihan pertama Anda untuk melihat ringkasan dan progres.'),
    ).toBeTruthy()
  })

  it('penjelasan opsional', () => {
    render(<EmptyState title="Belum ada riwayat" />)

    expect(screen.getByRole('heading', { name: 'Belum ada riwayat' })).toBeTruthy()
    // Tanpa action → memang tidak ada tombol (CTA opsional §7.7).
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('ikon dekoratif aria-hidden (bukan ilustrasi besar)', () => {
    const { container } = render(<EmptyState title="Judul" />)

    const ikon = container.querySelector('span[aria-hidden="true"]')
    expect(ikon).not.toBeNull()
    const svg = ikon?.querySelector('svg')
    expect(svg).not.toBeNull()
    // Ikon kecil (10 * 4px = 40 px), bukan ilustrasi yang menggeser CTA.
    expect(svg?.classList.contains('h-10')).toBe(true)
  })

  it('judul memakai heading (bukan teks sembarangan)', () => {
    render(<EmptyState title="Exercise tidak ditemukan" />)
    expect(screen.getByRole('heading', { level: 2, name: 'Exercise tidak ditemukan' })).toBeTruthy()
  })
})

describe('EmptyState — CTA §11.4', () => {
  it('CTA dirender sebagai Button primary dan bisa diklik', async () => {
    const user = userEvent.setup()
    const onAction = vi.fn()
    render(
      <EmptyState
        title="Belum ada workout"
        description="Catat latihan pertama Anda."
        action={{ label: 'Mulai Workout Pertama', onClick: onAction }}
      />,
    )

    const cta = screen.getByRole('button', { name: 'Mulai Workout Pertama' })
    expect(cta.className).toContain('bg-primary') // primary §11.4
    expect(cta.className).toMatch(/min-h-(touch|12)/) // target sentuh §7.2

    await user.click(cta)
    expect(onAction).toHaveBeenCalledTimes(1)
  })

  it('tanpa action tidak ada tombol', () => {
    render(<EmptyState title="Judul" description="Penjelasan." />)
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('action disabled tampil nonaktif + terhubung ke penjelas lewat aria-describedby (T2-03)', () => {
    render(
      <>
        <p id="helper-tambah">Form tambah exercise belum tersedia.</p>
        <EmptyState
          title="Belum ada exercise milik Anda"
          action={{
            label: 'Tambah Exercise',
            onClick: () => undefined,
            disabled: true,
            describedBy: 'helper-tambah',
          }}
        />
      </>,
    )

    const cta = screen.getByRole('button', { name: 'Tambah Exercise' })
    expect((cta as HTMLButtonElement).disabled).toBe(true)
    expect(cta.getAttribute('aria-describedby')).toBe('helper-tambah')
  })

  it('mendukung aksi tambahan lewat children', () => {
    render(
      <EmptyState
        title="Tidak ada workout pada periode ini"
        action={{ label: 'Tampilkan semua', onClick: vi.fn() }}
      >
        <button type="button">Mulai Workout</button>
      </EmptyState>,
    )

    expect(screen.getByRole('button', { name: 'Tampilkan semua' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Mulai Workout' })).toBeTruthy()
  })
})

describe('EmptyState — tidak menyalahkan pengguna §7.7', () => {
  it('judul dirender persis seperti yang diberikan caller', () => {
    // Komponen tidak menambah/mengubah nada; caller memilih frasa
    // sesuai katalog §11.4.
    render(<EmptyState title="Belum ada exercise milik Anda" />)
    expect(screen.getByRole('heading', { name: 'Belum ada exercise milik Anda' })).toBeTruthy()
  })
})
