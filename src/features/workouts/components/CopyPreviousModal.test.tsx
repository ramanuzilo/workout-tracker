// ============================================================
// EVOLTRA — uji CopyPreviousModal / O02 (UI_UX_SPEC.md §6.5,
// backlog T2-20)
//
// `usePreviousSets` di-mock: modal diuji perilaku UI (preview
// tanggal + seluruh set, label "Salin {n} set", peringatan D9,
// state loading/empty/error + Coba lagi/Tutup) — bukan jaringan.
// Perilaku hook/RPC sudah diuji di usePreviousSets.test.ts +
// api.test.ts (T2-20).
// ============================================================

import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AppError } from '@/lib/errors'
import type { AsyncState } from '@/hooks/useAsync'
import type { Exercise, PreviousSet } from '@/types/domain'

const h = vi.hoisted(() => ({
  riwayat: vi.fn(),
}))

vi.mock('@/hooks/usePreviousSets', () => ({
  usePreviousSets: h.riwayat,
}))

import { CopyPreviousModal } from './CopyPreviousModal'

const BENCH: Exercise = {
  id: 'e1',
  name: 'Bench Press',
  category: 'weight_training',
  trackingType: 'weighted',
  isCustom: false,
}

const PUSHUP: Exercise = {
  id: 'e2',
  name: 'Push-up',
  category: 'calisthenics',
  trackingType: 'bodyweight',
  isCustom: false,
}

const RIWAYAT: PreviousSet[] = [
  { sessionId: 's-9', workoutDate: '2026-12-05', setNumber: 1, reps: 10, weight: 60 },
  { sessionId: 's-9', workoutDate: '2026-12-05', setNumber: 2, reps: 10, weight: 60 },
  { sessionId: 's-9', workoutDate: '2026-12-05', setNumber: 3, reps: 8, weight: 62.5 },
]

const state = (override: Partial<AsyncState<PreviousSet[]>> = {}): AsyncState<PreviousSet[]> => ({
  data: RIWAYAT,
  loading: false,
  error: null,
  refetch: vi.fn(),
  ...override,
})

interface HostProps {
  open?: boolean
  exercise?: Exercise | null
  adaNilaiAktif?: boolean
  onSalin?: (sets: PreviousSet[]) => void
  onClose?: () => void
}

function Host({
  open = true,
  exercise = BENCH,
  adaNilaiAktif = false,
  onSalin = vi.fn(),
  onClose = vi.fn(),
}: HostProps) {
  return (
    <CopyPreviousModal
      open={open}
      exercise={exercise}
      adaNilaiAktif={adaNilaiAktif}
      onSalin={onSalin}
      onClose={onClose}
    />
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  h.riwayat.mockReturnValue(state())
})

describe('CopyPreviousModal — preview & salin (§6.5, T2-20)', () => {
  it('fetch hanya saat modal terbuka (§8.4: dipanggil saat dibuka)', () => {
    const { rerender } = render(<Host open={false} />)
    expect(h.riwayat).toHaveBeenCalledWith(null)

    rerender(<Host open />)
    expect(h.riwayat).toHaveBeenLastCalledWith('e1')
  })

  it('preview: nama exercise + tanggal sumber + SELURUH set (3 baris)', () => {
    render(<Host />)

    expect(screen.getByRole('dialog')).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Salin dari sesi sebelumnya' })).toBeTruthy()
    expect(screen.getByText('Bench Press')).toBeTruthy()
    expect(screen.getByText('Terakhir: 5 Des 2026')).toBeTruthy()

    // §6.5: seluruh set sesi terakhir, bukan hanya satu.
    const baris = screen.getAllByRole('row')
    // 1 header + 3 data
    expect(baris).toHaveLength(4)
    expect(baris[1].textContent).toContain('1')
    expect(baris[1].textContent).toContain('60')
    expect(baris[3].textContent).toContain('62.5')
  })

  it('tombol berlabel "Salin 3 set" (bukan "Gunakan set ini") → onSalin(preview)', () => {
    const onSalin = vi.fn()
    render(<Host onSalin={onSalin} />)

    expect(screen.queryByRole('button', { name: 'Gunakan set ini' })).toBeNull()
    const tombol = screen.getByRole('button', { name: 'Salin 3 set' })
    fireEvent.click(tombol)

    expect(onSalin).toHaveBeenCalledTimes(1)
    expect(onSalin).toHaveBeenCalledWith(RIWAYAT)
  })

  it('Batal menutup tanpa menyalin → onClose', () => {
    const onSalin = vi.fn()
    const onClose = vi.fn()
    render(<Host onSalin={onSalin} onClose={onClose} />)

    fireEvent.click(screen.getByRole('button', { name: 'Batal' }))
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(onSalin).not.toHaveBeenCalled()
  })

  it('bodyweight → kolom beban "—"; weighted → angka', () => {
    const { rerender } = render(<Host />)
    expect(screen.getAllByRole('row')[1].textContent).toContain('60')

    rerender(<Host exercise={PUSHUP} />)
    const baris = screen.getAllByRole('row')[1]
    expect(baris.textContent).toContain('—')
    expect(baris.textContent).not.toContain('60')
  })
})

describe('CopyPreviousModal — peringatan D9 (T2-20)', () => {
  it('set aktif sudah berisi nilai → "Set saat ini akan diganti."', () => {
    render(<Host adaNilaiAktif />)
    expect(screen.getByText('Set saat ini akan diganti.')).toBeTruthy()
  })

  it('set aktif masih kosong → tanpa peringatan', () => {
    render(<Host adaNilaiAktif={false} />)
    expect(screen.queryByText('Set saat ini akan diganti.')).toBeNull()
  })
})

describe('CopyPreviousModal — state (§6.5 table, T2-20)', () => {
  it('loading → "Mencari riwayat…" + skeleton, tanpa aksi salin', () => {
    h.riwayat.mockReturnValue(state({ data: null, loading: true }))
    render(<Host />)

    expect(screen.getByRole('dialog')).toBeTruthy()
    expect(screen.getByText('Mencari riwayat…')).toBeTruthy()
    expect(document.querySelector('[aria-busy="true"]')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /^Salin \d+ set$/ })).toBeNull()
  })

  it('tidak ada riwayat → judul + deskripsi + Tutup (bukan error)', () => {
    const onClose = vi.fn()
    h.riwayat.mockReturnValue(state({ data: [] }))
    render(<Host onClose={onClose} />)

    expect(screen.getByText('Belum ada riwayat untuk exercise ini')).toBeTruthy()
    expect(screen.getByText('Catat set pertama Anda secara manual.')).toBeTruthy()

    // [0] = ✕ header modal, [1] = CTA **Tutup** konten (§7.6 —
    // keduanya menutup; yang diuji CTA sesuai wireframe §6.5).
    const tombolTutup = screen.getAllByRole('button', { name: 'Tutup' })
    expect(tombolTutup.length).toBeGreaterThanOrEqual(2)
    fireEvent.click(tombolTutup[tombolTutup.length - 1])
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('button', { name: /^Salin \d+ set$/ })).toBeNull()
  })

  it('error → "Riwayat gagal dimuat." + Coba lagi (refetch, TANPA menutup modal) + Tutup', () => {
    const refetch = vi.fn()
    const onClose = vi.fn()
    h.riwayat.mockReturnValue(
      state({ data: null, error: new AppError('network', 'Koneksi bermasalah.'), refetch }),
    )
    render(<Host onClose={onClose} />)

    expect(screen.getByText('Riwayat gagal dimuat.')).toBeTruthy()
    expect(screen.getByText('Koneksi bermasalah.')).toBeTruthy()
    // Modal tetap terbuka di belakang (editor tidak tertutup, T2-20).
    expect(screen.getByRole('dialog')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Coba lagi' }))
    expect(refetch).toHaveBeenCalledTimes(1)
    expect(onClose).not.toHaveBeenCalled()

    const tombolTutup = screen.getAllByRole('button', { name: 'Tutup' })
    fireEvent.click(tombolTutup[tombolTutup.length - 1])
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('dialog')).toBeTruthy()
  })

  it('setelah Coba lagi membaik → preview tampil kembali', async () => {
    const refetch = vi.fn()
    h.riwayat.mockReturnValueOnce(
      state({ data: null, error: new AppError('network', 'Gagal.'), refetch }),
    )
    const { rerender } = render(<Host />)

    expect(screen.getByText('Riwayat gagal dimuat.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Coba lagi' }))
    expect(refetch).toHaveBeenCalledTimes(1)

    // Retry sukses → hook mengembalikan data (panggilan berikutnya).
    h.riwayat.mockReturnValue(state())
    rerender(<Host />)
    await waitFor(() => expect(screen.getByText('Terakhir: 5 Des 2026')).toBeTruthy())
    expect(screen.queryByText('Riwayat gagal dimuat.')).toBeNull()
  })
})
