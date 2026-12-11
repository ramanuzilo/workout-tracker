import { useState } from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Modal, type ModalProps } from './Modal'

interface HarnessProps extends Omit<ModalProps, 'open' | 'onClose' | 'title'> {
  initiallyOpen?: boolean
  onClose?: () => void
}

function Harness({ initiallyOpen = false, onClose, ...modalProps }: HarnessProps) {
  const [open, setOpen] = useState(initiallyOpen)
  const close = () => {
    setOpen(false)
    onClose?.()
  }
  return (
    <div>
      <button type="button" onClick={() => setOpen(true)}>
        Buka overlay
      </button>
      <Modal open={open} onClose={close} title="Judul Overlay" {...modalProps}>
        <input aria-label="Isi konten" />
        <button type="button">Aksi pertama</button>
        <button type="button">Aksi kedua</button>
      </Modal>
    </div>
  )
}

describe('Modal — portal & ARIA §7.6', () => {
  it('dirender ke document.body, di luar kontainer aplikasi', () => {
    const { container } = render(<Harness initiallyOpen />)

    const dialog = screen.getByRole('dialog')
    expect(document.body.contains(dialog)).toBe(true)
    expect(container.contains(dialog)).toBe(false)
  })

  it('punya role dialog, aria-modal, dan accessible name dari judul', () => {
    render(<Harness initiallyOpen />)

    const dialog = screen.getByRole('dialog', { name: 'Judul Overlay' })
    expect(dialog.getAttribute('aria-modal')).toBe('true')
    expect(dialog.tagName).toBe('DIV')
  })

  it('saat tertutup, tidak ada dialog di DOM', () => {
    render(<Harness />)
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})

describe('Modal — fokus §7.6', () => {
  it('fokus masuk ke dalam panel saat dibuka', async () => {
    render(<Harness initiallyOpen />)

    await waitFor(() => {
      const dialog = screen.getByRole('dialog')
      expect(dialog.contains(document.activeElement)).toBe(true)
    })
  })

  it('fokus kembali ke pemicu saat ditutup', async () => {
    const user = userEvent.setup()
    render(<Harness />)

    const trigger = screen.getByRole('button', { name: 'Buka overlay' })
    trigger.focus()
    await user.click(trigger)
    expect(screen.getByRole('dialog')).toBeTruthy()

    await user.keyboard('{Escape}')

    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(trigger)
  })

  it('Tab dari elemen terakhir melingkar ke elemen pertama (focus trap)', async () => {
    const user = userEvent.setup()
    render(<Harness initiallyOpen />)

    // Urutan fokus: tutup (header) → input → aksi pertama → aksi kedua.
    const close = screen.getByRole('button', { name: 'Tutup' })
    const last = screen.getByRole('button', { name: 'Aksi kedua' })
    last.focus()

    await user.tab()

    expect(document.activeElement).toBe(close)
  })

  it('Shift+Tab dari elemen pertama melingkar ke elemen terakhir', async () => {
    const user = userEvent.setup()
    render(<Harness initiallyOpen />)

    screen.getByRole('button', { name: 'Tutup' }).focus()

    await user.tab({ shift: true })

    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Aksi kedua' }))
  })

  it('Tab di tengah tidak dipaksa (pindah normal)', async () => {
    const user = userEvent.setup()
    render(<Harness initiallyOpen />)

    screen.getByRole('button', { name: 'Tutup' }).focus()
    await user.tab()

    expect(document.activeElement).toBe(screen.getByLabelText('Isi konten'))
  })
})

describe('Modal — tutup via Esc & backdrop §7.6', () => {
  it('Esc menutup overlay non-destruktif', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    render(<Harness initiallyOpen onClose={onClose} />)

    await user.keyboard('{Escape}')

    expect(onClose).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('klik backdrop menutup (sheet/modal)', () => {
    const onClose = vi.fn()
    render(<Harness initiallyOpen onClose={onClose} />)

    fireEvent.click(screen.getByRole('dialog').parentElement as HTMLElement)

    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('klik konten di dalam panel BUKAN backdrop', () => {
    const onClose = vi.fn()
    render(<Harness initiallyOpen onClose={onClose} />)

    fireEvent.click(screen.getByLabelText('Isi konten'))

    expect(onClose).not.toHaveBeenCalled()
  })

  it('closeOnBackdrop=false menahan klik backdrop', () => {
    const onClose = vi.fn()
    render(<Harness initiallyOpen onClose={onClose} closeOnBackdrop={false} />)

    fireEvent.click(screen.getByRole('dialog').parentElement as HTMLElement)

    expect(onClose).not.toHaveBeenCalled()
  })

  it('dismissible=false menahan Esc, backdrop, dan tombol tutup', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    render(<Harness initiallyOpen onClose={onClose} dismissible={false} />)

    await user.keyboard('{Escape}')
    expect(onClose).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('dialog').parentElement as HTMLElement)
    expect(onClose).not.toHaveBeenCalled()

    const close = screen.getByRole('button', { name: 'Tutup' })
    expect(close.hasAttribute('disabled')).toBe(true)
    fireEvent.click(close)
    expect(onClose).not.toHaveBeenCalled()
  })

  it('tombol tutup selalu terlihat (bukan hanya swipe) §7.6', () => {
    render(<Harness initiallyOpen variant="sheet" />)
    expect(screen.getByRole('button', { name: 'Tutup' })).toBeTruthy()
  })
})

describe('Modal — scroll lock §7.6', () => {
  it('mengunci scroll body saat terbuka dan melepas saat tertutup', async () => {
    const user = userEvent.setup()
    render(<Harness initiallyOpen />)

    expect(document.body.style.overflow).toBe('hidden')

    await user.keyboard('{Escape}')

    expect(document.body.style.overflow).toBe('')
  })
})

describe('Modal — varian §7.6', () => {
  it('sheet punya drag handle di mobile', () => {
    render(<Harness initiallyOpen variant="sheet" />)
    const dialog = screen.getByRole('dialog')
    // div tersembunyi khusus handle — bukan svg aria-hidden di tombol tutup.
    expect(dialog.querySelector('div[aria-hidden="true"]')).not.toBeNull()
  })

  it('modal dan dialog tanpa drag handle', () => {
    const { rerender } = render(<Harness initiallyOpen variant="modal" />)
    expect(screen.getByRole('dialog').querySelector('div[aria-hidden="true"]')).toBeNull()

    rerender(<Harness initiallyOpen variant="dialog" />)
    expect(screen.getByRole('dialog').querySelector('div[aria-hidden="true"]')).toBeNull()
  })

  it('dialog selalu max-w-sm; sheet/modal max-w-md di desktop', () => {
    const { rerender } = render(<Harness initiallyOpen variant="dialog" />)
    expect(screen.getByRole('dialog').className).toContain('max-w-sm')

    rerender(<Harness initiallyOpen variant="sheet" />)
    expect(screen.getByRole('dialog').className).toContain('md:max-w-md')
  })

  it('desktopWidth="lg" mengganti lebar desktop (§6.4 picker max-w-lg)', () => {
    const { rerender } = render(<Harness initiallyOpen variant="sheet" desktopWidth="lg" />)
    const panel = screen.getByRole('dialog')
    expect(panel.className).toContain('md:max-w-lg')
    expect(panel.className).not.toContain('md:max-w-md')

    rerender(<Harness initiallyOpen variant="sheet" />)
    expect(screen.getByRole('dialog').className).toContain('md:max-w-md')
  })

  it('konten panjang scroll sendiri, header & footer tetap di tempat', () => {
    render(<Harness initiallyOpen />)

    const dialog = screen.getByRole('dialog')
    expect(dialog.className).toContain('flex-col')
    const scrollArea = dialog.querySelector('.overflow-y-auto')
    expect(scrollArea).not.toBeNull()
  })
})

describe('Modal — swipe-down sheet (§6.4, §7.6)', () => {
  /** Area pegangan = induk dari header (induk h2 di dalam panel). */
  const areaSwipe = (): HTMLElement => {
    const dialog = screen.getByRole('dialog')
    return dialog.querySelector('h2')?.parentElement?.parentElement as HTMLElement
  }

  it('tarikan ≥ 80 px ke bawah menutup sheet', () => {
    const onClose = vi.fn()
    render(<Harness initiallyOpen onClose={onClose} variant="sheet" />)
    const area = areaSwipe()

    fireEvent.pointerDown(area, { clientY: 0 })
    fireEvent.pointerMove(area, { clientY: 100 })
    fireEvent.pointerUp(area, { clientY: 100 })

    expect(onClose).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('sheet mengikuti jari, lalu kembali ke posisi awal di bawah threshold', () => {
    render(<Harness initiallyOpen variant="sheet" />)
    const area = areaSwipe()
    const dialog = screen.getByRole('dialog')

    fireEvent.pointerDown(area, { clientY: 0 })
    fireEvent.pointerMove(area, { clientY: 40 })
    expect(dialog.style.transform).toBe('translateY(40px)')

    // 40 px < 80 px → tidak menutup; posisi kembali ke0 (snap-back).
    fireEvent.pointerUp(area, { clientY: 40 })
    expect(screen.queryByRole('dialog')).not.toBeNull()
    expect(screen.getByRole('dialog').style.transform).toBe('')
  })

  it('tarikan ke atas tidak menggeser dan tidak menutup', () => {
    const onClose = vi.fn()
    render(<Harness initiallyOpen onClose={onClose} variant="sheet" />)
    const area = areaSwipe()

    fireEvent.pointerDown(area, { clientY: 100 })
    fireEvent.pointerMove(area, { clientY: 40 })
    fireEvent.pointerUp(area, { clientY: 40 })

    expect(onClose).not.toHaveBeenCalled()
    expect(screen.getByRole('dialog').style.transform).toBe('')
  })

  it('pointerdown pada tombol tutup tidak memicu swipe (klik tetap jalan)', () => {
    const onClose = vi.fn()
    render(<Harness initiallyOpen onClose={onClose} variant="sheet" />)
    const close = screen.getByRole('button', { name: 'Tutup' })

    fireEvent.pointerDown(close, { clientY: 0 })
    fireEvent.pointerMove(areaSwipe(), { clientY: 100 })
    fireEvent.pointerUp(areaSwipe(), { clientY: 100 })

    expect(onClose).not.toHaveBeenCalled()
    // Klik biasa tetap menutup.
    fireEvent.click(close)
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('dismissible=false menahan swipe (seperti Esc & backdrop)', () => {
    const onClose = vi.fn()
    render(<Harness initiallyOpen onClose={onClose} variant="sheet" dismissible={false} />)
    const area = areaSwipe()

    fireEvent.pointerDown(area, { clientY: 0 })
    fireEvent.pointerMove(area, { clientY: 100 })
    fireEvent.pointerUp(area, { clientY: 100 })

    expect(onClose).not.toHaveBeenCalled()
    expect(screen.getByRole('dialog').style.transform).toBe('')
  })

  it('hanya varian sheet yang bisa di-swipe; modal tidak', () => {
    const onClose = vi.fn()
    render(<Harness initiallyOpen onClose={onClose} variant="modal" />)
    const area = areaSwipe()

    fireEvent.pointerDown(area, { clientY: 0 })
    fireEvent.pointerMove(area, { clientY: 100 })
    fireEvent.pointerUp(area, { clientY: 100 })

    expect(onClose).not.toHaveBeenCalled()
  })
})
