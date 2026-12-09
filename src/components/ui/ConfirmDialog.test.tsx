import { useState } from 'react'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ConfirmDialog } from './ConfirmDialog'

interface HarnessProps {
  processing?: boolean
  onCancel?: () => void
  onConfirm?: () => void
}

/**
 * Dialog dengan tombol pemicu di luar yang juga berlabel
 * "Hapus workout" (seperti daftar workout) — karena itu query
 * aksi di dalam dialog selalu di-scope dengan `within(dialog)`.
 */
function Harness({ processing = false, onCancel, onConfirm }: HarnessProps) {
  const [open, setOpen] = useState(false)
  const cancel = () => {
    onCancel?.()
    setOpen(false)
  }
  return (
    <div>
      <button type="button" onClick={() => setOpen(true)}>
        Hapus workout
      </button>
      <ConfirmDialog
        open={open}
        title="Hapus workout?"
        message={'"Push Day" akan dihapus permanen, termasuk semua set dan volumenya.'}
        confirmLabel="Hapus workout"
        cancelLabel="Batal"
        processing={processing}
        onCancel={cancel}
        onConfirm={() => onConfirm?.()}
      />
    </div>
  )
}

function openDialog() {
  fireEvent.click(screen.getByRole('button', { name: 'Hapus workout' }))
  return screen.getByRole('dialog', { name: 'Hapus workout?' })
}

function confirmButton(dialog: HTMLElement) {
  return within(dialog).getByRole('button', { name: 'Hapus workout' })
}

function cancelButton(dialog: HTMLElement) {
  return within(dialog).getByRole('button', { name: 'Batal' })
}

describe('ConfirmDialog — fokus awal §6.11 O03', () => {
  it('fokus awal pada Batal, bukan aksi destruktif', async () => {
    render(<Harness />)
    const dialog = openDialog()

    await waitFor(() => {
      expect(document.activeElement).toBe(cancelButton(dialog))
    })
  })

  it('fokus kembali ke pemicu setelah dialog ditutup', async () => {
    const user = userEvent.setup()
    render(<Harness />)

    const trigger = screen.getByRole('button', { name: 'Hapus workout' })
    trigger.focus()
    await user.click(trigger)

    await user.keyboard('{Escape}')

    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(trigger)
  })
})

describe('ConfirmDialog — tombol konfirmasi baru aktif setelah tampil §6.11', () => {
  it('saat baru terbuka, tombol konfirmasi masih disabled', () => {
    render(<Harness />)
    const dialog = openDialog()

    // Belum sempat setTimeout(0) berjalan — mencegah double tap.
    expect(confirmButton(dialog)).toHaveProperty('disabled', true)
  })

  it('menjadi aktif setelah dialog tampil (timeout berikutnya)', async () => {
    render(<Harness />)
    const dialog = openDialog()

    await waitFor(() => {
      expect(confirmButton(dialog)).toHaveProperty('disabled', false)
    })
  })

  it('klik konfirmasi setelah aktif memanggil onConfirm', async () => {
    const user = userEvent.setup()
    const onConfirm = vi.fn()
    render(<Harness onConfirm={onConfirm} />)
    const dialog = openDialog()

    await waitFor(() => {
      expect(confirmButton(dialog)).toHaveProperty('disabled', false)
    })
    await user.click(confirmButton(dialog))

    expect(onConfirm).toHaveBeenCalledTimes(1)
  })
})

describe('ConfirmDialog — Esc & backdrop = Batal §6.11', () => {
  it('Esc memanggil onCancel, bukan onConfirm', async () => {
    const user = userEvent.setup()
    const onCancel = vi.fn()
    const onConfirm = vi.fn()
    render(<Harness onCancel={onCancel} onConfirm={onConfirm} />)
    openDialog()

    await user.keyboard('{Escape}')

    expect(onCancel).toHaveBeenCalledTimes(1)
    expect(onConfirm).not.toHaveBeenCalled()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('klik backdrop memanggil onCancel', () => {
    const onCancel = vi.fn()
    render(<Harness onCancel={onCancel} />)
    const dialog = openDialog()

    fireEvent.click(dialog.parentElement as HTMLElement)

    expect(onCancel).toHaveBeenCalledTimes(1)
  })

  it('klik Batal memanggil onCancel', async () => {
    const user = userEvent.setup()
    const onCancel = vi.fn()
    render(<Harness onCancel={onCancel} />)
    const dialog = openDialog()

    await user.click(cancelButton(dialog))

    expect(onCancel).toHaveBeenCalledTimes(1)
  })
})

describe('ConfirmDialog — saat memproses §6.11', () => {
  it('label berubah jadi "Menghapus…" dan tidak bisa diklik lagi', async () => {
    const { rerender } = render(<Harness />)
    let dialog = openDialog()
    await waitFor(() => {
      expect(confirmButton(dialog)).toHaveProperty('disabled', false)
    })

    rerender(<Harness processing />)
    dialog = screen.getByRole('dialog', { name: 'Hapus workout?' })

    const confirm = within(dialog).getByRole('button', { name: 'Menghapus…' })
    // aria-disabled + aria-busy (bukan disabled native, agar tetap fokusable).
    expect(confirm.getAttribute('aria-disabled')).toBe('true')
    expect(confirm.getAttribute('aria-busy')).toBe('true')
    expect(confirm).toHaveProperty('disabled', false)

    // Klik ditahan selama proses.
    const onConfirm = vi.fn()
    rerender(<Harness processing onConfirm={onConfirm} />)
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Menghapus…' }))
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it('Batal ikut disabled selama proses', () => {
    const { rerender } = render(<Harness />)
    const dialog = openDialog()
    rerender(<Harness processing />)

    expect(cancelButton(dialog)).toHaveProperty('disabled', true)
  })

  it('Esc TIDAK menutup dialog yang sedang memproses', async () => {
    const user = userEvent.setup()
    const onCancel = vi.fn()
    const { rerender } = render(<Harness onCancel={onCancel} />)
    openDialog()
    rerender(<Harness onCancel={onCancel} processing />)

    await user.keyboard('{Escape}')

    expect(onCancel).not.toHaveBeenCalled()
    expect(screen.getByRole('dialog')).toBeTruthy()
  })

  it('backdrop TIDAK menutup dialog yang sedang memproses', () => {
    const onCancel = vi.fn()
    const { rerender } = render(<Harness onCancel={onCancel} />)
    const dialog = openDialog()
    rerender(<Harness onCancel={onCancel} processing />)

    fireEvent.click(dialog.parentElement as HTMLElement)

    expect(onCancel).not.toHaveBeenCalled()
    expect(screen.getByRole('dialog')).toBeTruthy()
  })

  it('fokus berpindah ke tombol konfirmasi (tidak jatuh ke body)', async () => {
    const { rerender } = render(<Harness />)
    const dialog = openDialog()
    // Proses hanya bisa dimulai dari tombol yang sudah aktif.
    await waitFor(() => {
      expect(confirmButton(dialog)).toHaveProperty('disabled', false)
    })

    rerender(<Harness processing />)

    await waitFor(() => {
      const current = screen.getByRole('dialog', { name: 'Hapus workout?' })
      expect(document.activeElement).toBe(
        within(current).getByRole('button', { name: 'Menghapus…' }),
      )
    })
  })
})

describe('ConfirmDialog — bentuk §6.11', () => {
  it('mempunyai judul, pesan, dan dua aksi', () => {
    render(<Harness />)
    const dialog = openDialog()

    expect(
      screen.getByText('"Push Day" akan dihapus permanen, termasuk semua set dan volumenya.'),
    ).toBeTruthy()
    expect(cancelButton(dialog)).toBeTruthy()
    expect(confirmButton(dialog)).toBeTruthy()
  })

  it('menggunakan varian dialog (centered max-w-sm)', () => {
    render(<Harness />)
    expect(openDialog().className).toContain('max-w-sm')
  })
})
