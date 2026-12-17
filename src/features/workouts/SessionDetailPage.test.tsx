// ============================================================
// EVOLTRA — uji SessionDetailPage (UI_UX_SPEC.md §6.6 P05,
// backlog T2-18)
//
// `getWorkoutSession` di-mock (T2-17, §6.6) → halaman diuji
// perilaku UI: header + metadata (tanggal format lokal), kartu
// TOTAL VOLUME (§7.1 `sessionVolume`, `N/A` tanpa external load),
// catatan kondisional, kartu exercise + tabel set (set #, reps,
// beban, volume per set; bodyweight → `—`), skeleton saat memuat
// (§11.3), layar **Tidak ditemukan** + CTA History (§6.11), banner
// **Coba lagi** saat gagal muat, dan aksi Edit → `/workout/:id/edit`.
// Tombol **Hapus workout** dikunci keberadaannya saja — O03 +
// `deleteWorkoutSession` menyusul T2-19.
// ============================================================

import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AppError } from '@/lib/errors'
import type { Exercise, WorkoutSession } from '@/types/domain'

const h = vi.hoisted(() => ({
  /** `getWorkoutSession` (§6.6) — diatur per test. */
  muat: vi.fn(),
}))

vi.mock('./api', () => ({
  getWorkoutSession: h.muat,
}))

import { SessionDetailPage } from './SessionDetailPage'

const BENCH: Exercise = {
  id: 'e-bench',
  name: 'Bench Press',
  category: 'weight_training',
  trackingType: 'weighted',
  isCustom: false,
}

const PUSHUP: Exercise = {
  id: 'e-pushup',
  name: 'Push-up',
  category: 'calisthenics',
  trackingType: 'bodyweight',
  isCustom: false,
}

/**
 * Sesi campuran weighted/bodyweight (verifikasi manual T2-18):
 * Bench 10×60 + 8×62,5 → volume 1.100 kg; Push-up 15 reps tanpa
 * beban → `N/A`. Total sesi 1.100 kg dari 3 set, 2 exercise.
 */
const SESI: WorkoutSession = {
  id: 'sesi-1',
  name: 'Push Day',
  workoutDate: '2026-12-10',
  notes: 'Fokus kontrol tempo.',
  exercises: [
    {
      id: 'we-0',
      exerciseId: 'e-bench',
      order: 1,
      exercise: BENCH,
      sets: [
        { id: 'st-1', setNumber: 1, reps: 10, weight: 60 },
        { id: 'st-2', setNumber: 2, reps: 8, weight: 62.5 },
      ],
    },
    {
      id: 'we-1',
      exerciseId: 'e-pushup',
      order: 2,
      exercise: PUSHUP,
      sets: [{ id: 'st-3', setNumber: 1, reps: 15, weight: 0 }],
    },
  ],
}

const buka = (path = '/workout/sesi-1') =>
  render(
    <MemoryRouter initialEntries={['/history', path]}>
      <Routes>
        <Route path="/history" element={<p>Halaman history</p>} />
        <Route path="/workout/:id" element={<SessionDetailPage />} />
        <Route path="/workout/:id/edit" element={<p>Halaman edit</p>} />
      </Routes>
    </MemoryRouter>,
  )

beforeEach(() => {
  vi.clearAllMocks()
  h.muat.mockResolvedValue(SESI)
})

describe('SessionDetailPage — konten (§6.6)', () => {
  it('header: nama sesi + tanggal format lokal + jumlah exercise', async () => {
    buka()
    expect(await screen.findByRole('heading', { name: 'Push Day' })).toBeTruthy()
    // Bukan ISO (§6.6 "Aturan tampilan": `5 Des 2026`).
    expect(screen.getByText('10 Des 2026 · 2 exercise')).toBeTruthy()
    expect(screen.queryByText('2026-12-10')).toBeNull()
  })

  it('kartu TOTAL VOLUME: volume sesi + jumlah set', async () => {
    buka()
    await screen.findByRole('heading', { name: 'Push Day' })
    const ringkasan = screen.getByRole('region', { name: 'Total volume' })
    expect(within(ringkasan).getByText('1.100 kg')).toBeTruthy()
    expect(within(ringkasan).getByText('3 set')).toBeTruthy()
  })

  it('catatan tampil bila ada isinya', async () => {
    buka()
    await screen.findByRole('heading', { name: 'Push Day' })
    expect(screen.getByRole('heading', { name: 'Catatan' })).toBeTruthy()
    expect(screen.getByText('Fokus kontrol tempo.')).toBeTruthy()
  })

  it('catatan kosong menyembunyikan section catatan', async () => {
    h.muat.mockResolvedValue({ ...SESI, notes: '' })
    buka()
    await screen.findByRole('heading', { name: 'Push Day' })
    expect(screen.queryByRole('heading', { name: 'Catatan' })).toBeNull()
  })

  it('kartu exercise: nomor, nama, kategori · tipe tracking', async () => {
    buka()
    const daftar = await screen.findByRole('list', { name: 'Exercise dalam sesi' })
    const kartu = within(daftar).getAllByRole('listitem')
    expect(kartu).toHaveLength(2)
    expect(within(kartu[0]).getByText('1. Bench Press')).toBeTruthy()
    expect(within(kartu[0]).getByText('Weight training · Berbeban')).toBeTruthy()
    expect(within(kartu[1]).getByText('2. Push-up')).toBeTruthy()
    expect(within(kartu[1]).getByText('Calisthenics · Bodyweight')).toBeTruthy()
  })

  it('tabel set: set #, reps, beban, volume per set + volume exercise', async () => {
    buka()
    const daftar = await screen.findByRole('list', { name: 'Exercise dalam sesi' })
    const bench = within(within(daftar).getAllByRole('listitem')[0])
    const baris = within(bench.getByRole('table')).getAllByRole('row')
    // baris[0] = header; baris[1] = set 1 (10 × 60 = 600).
    expect(within(baris[1]).getByText('1')).toBeTruthy()
    expect(within(baris[1]).getByText('10')).toBeTruthy()
    expect(within(baris[1]).getByText('60 kg')).toBeTruthy()
    expect(within(baris[1]).getByText('600 kg')).toBeTruthy()
    // baris[2] = set 2 (8 × 62,5 = 500).
    expect(within(baris[2]).getByText('62,5 kg')).toBeTruthy()
    expect(within(baris[2]).getByText('500 kg')).toBeTruthy()
    // Footer volume exercise.
    expect(bench.getByTestId('volume-exercise').textContent).toBe('1.100 kg')
  })

  it('set bodyweight: beban & volume `—`, volume exercise `N/A` (bukan 0)', async () => {
    buka()
    const daftar = await screen.findByRole('list', { name: 'Exercise dalam sesi' })
    const pushup = within(within(daftar).getAllByRole('listitem')[1])
    const baris = within(pushup.getByRole('table')).getAllByRole('row')
    expect(within(baris[1]).getByText('15')).toBeTruthy()
    // Beban & volume per set tampil `—`, tidak pernah `0 kg` (D19).
    expect(within(baris[1]).getAllByText('—')).toHaveLength(2)
    expect(within(baris[1]).queryByText('0 kg')).toBeNull()
    expect(pushup.getByTestId('volume-exercise').textContent).toBe('N/A')
    expect(screen.getAllByTestId('volume-exercise')).toHaveLength(2)
  })
})

describe('SessionDetailPage — state (§11, §6.6)', () => {
  it('memuat → skeleton + pengumuman status, tanpa konten', () => {
    h.muat.mockReturnValue(new Promise(() => {})) // tak pernah selesai
    buka()
    const status = screen.getByRole('status')
    expect(within(status).getByText('Memuat workout…')).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Push Day' })).toBeNull()
    expect(screen.queryByRole('table')).toBeNull()
  })

  it('tidak ditemukan (URL fiktif / sesi akun lain) → layar §6.11 + CTA History', async () => {
    h.muat.mockRejectedValue(
      new AppError('not_found', 'Data tidak ditemukan atau bukan milik Anda.'),
    )
    buka('/workout/00000000-0000-0000-0000-000000000000')
    expect(
      await screen.findByRole('heading', { name: 'Workout tidak ditemukan' }),
    ).toBeTruthy()
    // Pesan ramah tanpa detail teknis (§6.11 / §11.5).
    expect(
      screen.getByText('Data mungkin sudah dihapus atau bukan milik akun ini.'),
    ).toBeTruthy()
    expect(screen.queryByText(/PGRST|uuid|workout_sessions/i)).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Kembali ke History' }))
    expect(screen.getByText('Halaman history')).toBeTruthy()
  })

  it('gagal muat → banner pesan ramah + Coba lagi memuat ulang', async () => {
    h.muat
      .mockRejectedValueOnce(
        new AppError('network', 'Tidak dapat terhubung. Periksa koneksi internet Anda.'),
      )
      .mockResolvedValueOnce(SESI)
    buka()
    expect(
      await screen.findByText('Tidak dapat terhubung. Periksa koneksi internet Anda.'),
    ).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Coba lagi' }))
    expect(await screen.findByRole('heading', { name: 'Push Day' })).toBeTruthy()
    expect(h.muat).toHaveBeenCalledTimes(2)
  })
})

describe('SessionDetailPage — aksi (§6.6)', () => {
  it('Edit Workout (mobile) → /workout/:id/edit', async () => {
    buka()
    await screen.findByRole('heading', { name: 'Push Day' })
    fireEvent.click(screen.getByRole('button', { name: 'Edit Workout' }))
    expect(screen.getByText('Halaman edit')).toBeTruthy()
  })

  it('Edit (desktop, di header) → /workout/:id/edit', async () => {
    buka()
    await screen.findByRole('heading', { name: 'Push Day' })
    fireEvent.click(screen.getByRole('button', { name: /^Edit$/ }))
    expect(screen.getByText('Halaman edit')).toBeTruthy()
  })

  it('Hapus workout tampil terpisah (penyambungan O03 menyusul T2-19)', async () => {
    buka()
    await screen.findByRole('heading', { name: 'Push Day' })
    const tombol = screen.getAllByRole('button', { name: 'Hapus workout' })
    expect(tombol).toHaveLength(1)
    expect(tombol[0].className).toContain('bg-danger')
  })
})
