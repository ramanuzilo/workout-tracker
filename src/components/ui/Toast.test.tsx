import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider, useToast } from './Toast'

function Harness() {
  const toast = useToast()
  return (
    <div>
      <button type="button" onClick={() => toast.success('Workout tersimpan.')}>
        Sukses
      </button>
      <button type="button" onClick={() => toast.info('3 set disalin dari 5 Des 2026.')}>
        Info
      </button>
      <button type="button" onClick={() => toast.error('Workout gagal dihapus. Coba lagi.')}>
        Error
      </button>
      <button type="button" onClick={() => toast.undo('Set dihapus.', onUndoCallback)}>
        Undo
      </button>
    </div>
  )
}

const onUndoCallback = vi.fn()

function renderToast() {
  return render(
    <ToastProvider>
      <Harness />
    </ToastProvider>,
  )
}

afterEach(() => {
  vi.useRealTimers()
  onUndoCallback.mockReset()
})

describe('Toast — provider & hook', () => {
  it('useToast di luar provider melempar error yang jelas', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    function Orphan() {
      useToast()
      return null
    }
    expect(() => render(<Orphan />)).toThrow(/ToastProvider/)
    spy.mockRestore()
  })

  it('region live region ada di DOM sejak awal (bukan muncul belakangan)', () => {
    renderToast()

    expect(document.querySelector('[aria-live="polite"]')).not.toBeNull()
    expect(document.querySelector('[aria-live="assertive"]')).not.toBeNull()
  })
})

describe('Toast — varian & live region §6.11', () => {
  it('sukses masuk ke region polite', () => {
    renderToast()
    fireEvent.click(screen.getByRole('button', { name: 'Sukses' }))

    const message = screen.getByText('Workout tersimpan.')
    expect(message.closest('[aria-live="polite"]')).not.toBeNull()
    expect(message.closest('[aria-live="assertive"]')).toBeNull()
  })

  it('error masuk ke region assertive', () => {
    renderToast()
    fireEvent.click(screen.getByRole('button', { name: 'Error' }))

    const message = screen.getByText('Workout gagal dihapus. Coba lagi.')
    expect(message.closest('[aria-live="assertive"]')).not.toBeNull()
    expect(message.closest('[aria-live="polite"]')).toBeNull()
  })

  it('undo menampilkan pesan + tombol Urungkan', () => {
    renderToast()
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))

    expect(screen.getByText('Set dihapus.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Urungkan' })).toBeTruthy()
  })

  it('klik Urungkan menjalankan callback lalu menutup toast', () => {
    renderToast()
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))

    fireEvent.click(screen.getByRole('button', { name: 'Urungkan' }))

    expect(onUndoCallback).toHaveBeenCalledTimes(1)
    expect(screen.queryByText('Set dihapus.')).toBeNull()
  })
})

describe('Toast — maksimal satu §6.11', () => {
  it('toast baru menggantikan toast lama', () => {
    renderToast()

    fireEvent.click(screen.getByRole('button', { name: 'Sukses' }))
    expect(screen.getByText('Workout tersimpan.')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Info' }))
    expect(screen.queryByText('Workout tersimpan.')).toBeNull()
    expect(screen.getByText('3 set disalin dari 5 Des 2026.')).toBeTruthy()
  })

  it('hanya satu kartu toast yang terlihat pada satu waktu', () => {
    renderToast()

    fireEvent.click(screen.getByRole('button', { name: 'Sukses' }))
    fireEvent.click(screen.getByRole('button', { name: 'Error' }))

    // Region kosong tidak punya anak; hanya SATU region yang terisi.
    const terisi = document.querySelectorAll('[aria-live] > div')
    expect(terisi).toHaveLength(1)
    expect(terisi[0].closest('[aria-live]')?.getAttribute('aria-live')).toBe('assertive')
  })
})

describe('Toast — dapat ditutup §6.11', () => {
  it('tombol Tutup notifikasi menutup toast', () => {
    renderToast()
    fireEvent.click(screen.getByRole('button', { name: 'Sukses' }))

    fireEvent.click(screen.getByRole('button', { name: 'Tutup notifikasi' }))

    expect(screen.queryByText('Workout tersimpan.')).toBeNull()
  })
})

describe('Toast — durasi §6.11', () => {
  it('sukses tampil ±4 dtk lalu hilang sendiri', () => {
    vi.useFakeTimers()
    renderToast()
    fireEvent.click(screen.getByRole('button', { name: 'Sukses' }))

    act(() => {
      vi.advanceTimersByTime(3999)
    })
    expect(screen.getByText('Workout tersimpan.')).toBeTruthy()

    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(screen.queryByText('Workout tersimpan.')).toBeNull()
  })

  it('info tampil 3 dtk', () => {
    vi.useFakeTimers()
    renderToast()
    fireEvent.click(screen.getByRole('button', { name: 'Info' }))

    act(() => {
      vi.advanceTimersByTime(3000)
    })
    expect(screen.queryByText('3 set disalin dari 5 Des 2026.')).toBeNull()
  })

  it('error tampil 5 dtk (lebih lama agar sempat dibaca)', () => {
    vi.useFakeTimers()
    renderToast()
    fireEvent.click(screen.getByRole('button', { name: 'Error' }))

    act(() => {
      vi.advanceTimersByTime(4999)
    })
    expect(screen.getByText('Workout gagal dihapus. Coba lagi.')).toBeTruthy()

    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(screen.queryByText('Workout gagal dihapus. Coba lagi.')).toBeNull()
  })

  it('undo tampil 5 dtk', () => {
    vi.useFakeTimers()
    renderToast()
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))

    act(() => {
      vi.advanceTimersByTime(5000)
    })
    expect(screen.queryByText('Set dihapus.')).toBeNull()
  })

  it('timer lama dibatalkan saat toast baru menggantikan', () => {
    vi.useFakeTimers()
    renderToast()

    fireEvent.click(screen.getByRole('button', { name: 'Sukses' }))
    act(() => {
      vi.advanceTimersByTime(2000)
    })
    fireEvent.click(screen.getByRole('button', { name: 'Info' }))

    // Bila timer sukses lama tidak dibatalkan, ia akan mematikan info
    // pada titik ini (2000 + 2000 = 4000 ms sejak toast sukses muncul).
    act(() => {
      vi.advanceTimersByTime(2000)
    })
    expect(screen.getByText('3 set disalin dari 5 Des 2026.')).toBeTruthy()
  })
})

describe('Toast — posisi & tampilan §6.11', () => {
  it('region pointer-events-none, kartu tetap bisa diklik', () => {
    renderToast()
    fireEvent.click(screen.getByRole('button', { name: 'Sukses' }))

    const region = screen.getByText('Workout tersimpan.').closest('[aria-live]') as HTMLElement
    expect(region.className).toContain('pointer-events-none')

    const card = region.firstElementChild as HTMLElement
    expect(card.className).toContain('pointer-events-auto')
    // Di atas bottom nav (96 px) di mobile; top-right di desktop.
    expect(region.className).toContain('bottom-24')
    expect(region.className).toContain('md:right-4')
  })

  it('memakai token warna varian, tanpa hex hardcode', () => {
    renderToast()

    fireEvent.click(screen.getByRole('button', { name: 'Sukses' }))
    const sukses = screen
      .getByText('Workout tersimpan.')
      .closest('[aria-live]')?.firstElementChild as HTMLElement
    expect(sukses.className).toContain('border-l-success')

    fireEvent.click(screen.getByRole('button', { name: 'Error' }))
    const error = screen
      .getByText('Workout gagal dihapus. Coba lagi.')
      .closest('[aria-live]')?.firstElementChild as HTMLElement
    expect(error.className).toContain('border-l-danger')
  })
})
