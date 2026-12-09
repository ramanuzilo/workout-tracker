import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Button, IconButton } from './Button'

describe('Button — dasar', () => {
  it('merender label dan memakai type="button" secara default', () => {
    render(<Button>Simpan Workout</Button>)

    const button = screen.getByRole('button', { name: 'Simpan Workout' }) as HTMLButtonElement
    expect(button.type).toBe('button')
  })

  it('memicu onClick saat diklik', async () => {
    const user = userEvent.setup()
    const onClick = vi.fn()
    render(<Button onClick={onClick}>Masuk</Button>)

    await user.click(screen.getByRole('button', { name: 'Masuk' }))

    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('Enter pada tombol yang difokus memicu click (keyboard)', async () => {
    const user = userEvent.setup()
    const onClick = vi.fn()
    render(<Button onClick={onClick}>Mulai Workout</Button>)

    const button = screen.getByRole('button', { name: 'Mulai Workout' })
    button.focus()
    await user.keyboard('{Enter}')

    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('Esc pada tombol tidak memicu click', async () => {
    const user = userEvent.setup()
    const onClick = vi.fn()
    render(<Button onClick={onClick}>Masuk</Button>)

    screen.getByRole('button', { name: 'Masuk' }).focus()
    await user.keyboard('{Escape}')

    expect(onClick).not.toHaveBeenCalled()
  })
})

describe('Button — varian §7.2', () => {
  it('primary memakai token primary/on-primary', () => {
    render(<Button variant="primary">Simpan</Button>)
    const className = screen.getByRole('button', { name: 'Simpan' }).className
    expect(className).toContain('bg-primary')
    expect(className).toContain('text-on-primary')
  })

  it('secondary outline, ghost tanpa border, danger filled danger', () => {
    const { rerender } = render(<Button variant="secondary">Tambah Set</Button>)
    expect(screen.getByRole('button', { name: 'Tambah Set' }).className).toContain('border-line')

    rerender(<Button variant="ghost">Lihat semua</Button>)
    const ghost = screen.getByRole('button', { name: 'Lihat semua' })
    expect(ghost.className).toContain('text-primary')
    expect(ghost.className).not.toContain('border-line')

    rerender(<Button variant="danger">Hapus workout</Button>)
    const danger = screen.getByRole('button', { name: 'Hapus workout' })
    expect(danger.className).toContain('bg-danger')
    expect(danger.className).toContain('text-on-danger')
  })

  it('setiap varian punya target sentuh minimal 44 px (token min-h-touch)', () => {
    render(
      <>
        <Button variant="primary">A</Button>
        <Button variant="secondary">B</Button>
        <Button variant="ghost">C</Button>
        <Button variant="danger">D</Button>
        <Button size="sm">E</Button>
        <Button size="lg">F</Button>
      </>,
    )
    for (const name of ['A', 'B', 'C', 'D', 'E', 'F']) {
      expect(screen.getByRole('button', { name }).className).toMatch(/min-h-(touch|12)/)
    }
  })

  it('size="lg" 48 px di mobile (min-h-12) dan kembali 44 px di desktop', () => {
    render(<Button size="lg">Simpan Workout</Button>)
    const className = screen.getByRole('button', { name: 'Simpan Workout' }).className
    expect(className).toContain('min-h-12')
    expect(className).toContain('sm:min-h-touch')
  })

  it('focus-visible memakai ring, bukan outline', () => {
    render(<Button>Fokus</Button>)
    const className = screen.getByRole('button', { name: 'Fokus' }).className
    expect(className).toContain('focus-visible:ring-2')
    expect(className).toContain('focus-visible:outline-none')
  })
})

describe('Button — loading (§7.2)', () => {
  it('menandai aria-busy, menampilkan spinner, dan menahan klik', () => {
    const onClick = vi.fn()
    const { container } = render(
      <Button loading onClick={onClick}>
        Simpan Workout
      </Button>,
    )

    const button = screen.getByRole('button', { name: 'Simpan Workout' })
    expect(button.getAttribute('aria-busy')).toBe('true')
    expect(container.querySelector('svg.animate-spin')).not.toBeNull()

    fireEvent.click(button)
    expect(onClick).not.toHaveBeenCalled()
  })

  it('menjaga lebar: label lama tetap dirender dengan opacity-0', () => {
    render(<Button loading>Simpan Workout</Button>)

    const span = screen.getByText('Simpan Workout')
    expect(span.className).toContain('opacity-0')
    expect(span.className).toContain('gap-2')
  })

  it('loading tidak menghapus fokus (aria-disabled, bukan disabled)', () => {
    render(<Button loading>Simpan</Button>)
    const button = screen.getByRole('button', { name: 'Simpan' })

    expect(button.hasAttribute('disabled')).toBe(false)
    expect(button.getAttribute('aria-disabled')).toBe('true')
    button.focus()
    expect(document.activeElement).toBe(button)
  })
})

describe('Button — disabled', () => {
  it('disabled native tidak memicu onClick', () => {
    const onClick = vi.fn()
    render(
      <Button disabled onClick={onClick}>
        Hapus
      </Button>,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Hapus' }))
    expect(onClick).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Hapus' }).className).toContain('disabled:opacity-50')
  })
})

describe('IconButton — varian Icon §7.2', () => {
  it('hanya ikon + aria-label, tanpa teks', () => {
    render(
      <IconButton
        label="Tutup"
        icon={<svg data-testid="ikon" />}
      />,
    )

    const button = screen.getByRole('button', { name: 'Tutup' })
    expect(button.textContent).toBe('')
    expect(screen.getByTestId('ikon')).toBeTruthy()
  })

  it('target 44×44 px (min-h-touch + min-w-touch)', () => {
    render(<IconButton label="Kembali" icon={<svg />} />)
    const className = screen.getByRole('button', { name: 'Kembali' }).className
    expect(className).toContain('min-h-touch')
    expect(className).toContain('min-w-touch')
  })
})

describe('Button — ikon di kiri label (§7.2)', () => {
  it('ikon dirender sebelum teks', () => {
    render(
      <Button
        icon={
          <svg data-testid="ikon" />
        }
      >
        Tambah Exercise
      </Button>,
    )

    // Teks label ada di dalam span yang sama dengan ikonnya.
    const span = screen.getByText('Tambah Exercise')
    expect(span.firstElementChild).toBe(screen.getByTestId('ikon'))
  })
})
