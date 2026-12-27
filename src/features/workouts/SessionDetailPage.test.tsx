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
// T2-19: `deleteWorkoutSession` di-mock → **O03** (dialog menyebut
// nama sesi + sifat permanen, fokus Batal), Batal tanpa API,
// konfirmasi → hapus + toast "Workout dihapus." + navigasi History,
// gagal → banner + data tetap + **Coba lagi** retry (§8.8).
// ============================================================

import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@/components/ui/Toast'
import { AppError, mapSupabaseError } from '@/lib/errors'
import type { Exercise, WorkoutSession } from '@/types/domain'

const h = vi.hoisted(() => ({
  /** `getWorkoutSession` (§6.6) — diatur per test. */
  muat: vi.fn(),
  /** `deleteWorkoutSession` (§6.3, T2-19) — diatur per test. */
  hapus: vi.fn(),
}))

vi.mock('./api', () => ({
  getWorkoutSession: h.muat,
  deleteWorkoutSession: h.hapus,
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

/** Target `scrollIntoView` terakhir (revisi T4-12 #5) — jsdom tidak
 *  mengimplementasikan metode ini, jadi dipasang sekali di sini. */
let elemenScrollTerakhir: Element | null = null
function catatScroll(elemen: Element) {
  elemenScrollTerakhir = elemen
}
Element.prototype.scrollIntoView = function (this: Element) {
  catatScroll(this)
}

const buka = (path = '/workout/sesi-1', state: unknown = null) =>
  render(
    <MemoryRouter initialEntries={['/history', { pathname: path, state }]}>
      <ToastProvider>
        <Routes>
          <Route path="/history" element={<p>Halaman history</p>} />
          <Route path="/workout/:id" element={<SessionDetailPage />} />
          <Route path="/workout/:id/edit" element={<p>Halaman edit</p>} />
        </Routes>
      </ToastProvider>
    </MemoryRouter>,
  )

beforeEach(() => {
  vi.clearAllMocks()
  h.muat.mockResolvedValue(SESI)
  h.hapus.mockResolvedValue(undefined)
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

  it('PGRST116 dari API → rantai mapSupabaseError → layar not-found, BUKAN crash (§12.2, T4-09)', async () => {
    // Rantai penuh §12.2: kode Postgres mentah dari PostgREST →
    // pemetaan error ramah → halaman menampilkan not-found. Tidak
    // ada pesan mentah (PGRST/SQL) dan tidak ada crash.
    h.muat.mockRejectedValue(
      mapSupabaseError({
        code: 'PGRST116',
        message: 'JSON object requested, multiple (or no) rows returned',
      }),
    )

    buka('/workout/00000000-0000-0000-0000-000000000000')

    expect(
      await screen.findByRole('heading', { name: 'Workout tidak ditemukan' }),
    ).toBeTruthy()
    expect(screen.queryByText(/PGRST116|JSON object requested/i)).toBeNull()
    // Tidak crash: CTA tetap berfungsi.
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

  it('Coba lagi → banner TETAP selama retry + tombol loading; sukses → hilang (§11.9, T4-06)', async () => {
    // Retry yang belum selesai (promise ditahan) → banner wajib tetap
    // tampil dengan tombol loading, bukan menghilang (§11.9).
    let selesai: (s: WorkoutSession) => void = () => {}
    h.muat
      .mockRejectedValueOnce(
        new AppError('network', 'Tidak dapat terhubung. Periksa koneksi internet Anda.'),
      )
      .mockImplementationOnce(
        () =>
          new Promise<WorkoutSession>((resolve) => {
            selesai = resolve
          }),
      )
    buka()

    expect(
      await screen.findByText('Tidak dapat terhubung. Periksa koneksi internet Anda.'),
    ).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Coba lagi' }))

    const tombol = await screen.findByRole('button', { name: 'Coba lagi' })
    expect(tombol.getAttribute('aria-busy')).toBe('true')
    expect(
      screen.getByText('Tidak dapat terhubung. Periksa koneksi internet Anda.'),
    ).toBeTruthy()

    // Retry sukses → banner hilang, data tampil.
    selesai(SESI)
    expect(await screen.findByRole('heading', { name: 'Push Day' })).toBeTruthy()
    expect(screen.queryByText('Tidak dapat terhubung. Periksa koneksi internet Anda.')).toBeNull()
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

  it('Hapus workout tampil terpisah di bawah (danger, §6.6)', async () => {
    buka()
    await screen.findByRole('heading', { name: 'Push Day' })
    const tombol = screen.getAllByRole('button', { name: 'Hapus workout' })
    expect(tombol).toHaveLength(1)
    expect(tombol[0].className).toContain('bg-danger')
  })

  it('Edit & Hapus workout seragam size md, teks text-sm (revisi T4-12 #2)', async () => {
    buka()
    await screen.findByRole('heading', { name: 'Push Day' })
    // md = `text-sm` (14 px) — ketiga tombol edit/hapus sama ukuran
    // DAN sama ukuran teks (bukan text-base seperti lg).
    const editMobile = screen.getByRole('button', { name: 'Edit Workout' })
    const editHeader = screen.getByRole('button', { name: /^Edit$/ })
    const hapus = screen.getAllByRole('button', { name: 'Hapus workout' })[0]
    for (const tombol of [editMobile, editHeader, hapus]) {
      expect(tombol.className).toContain('text-sm')
      expect(tombol.className).not.toContain('text-base')
      expect(tombol.className).toContain('min-h-touch')
    }
  })
})

describe('SessionDetailPage — hapus workout (O03, T2-19)', () => {
  /** Buka dialog O03 dari tombol Hapus; tunggu konfirmasi armed. */
  const bukaDialog = async () => {
    buka()
    await screen.findByRole('heading', { name: 'Push Day' })
    fireEvent.click(screen.getByRole('button', { name: 'Hapus workout' }))
    const dialog = await screen.findByRole('dialog')
    // Tombol konfirmasi baru aktif SETELAH dialog tampil (O03).
    await waitFor(() => {
      const konfirmasi = within(dialog).getByRole('button', {
        name: 'Hapus workout',
      }) as HTMLButtonElement
      expect(konfirmasi.disabled).toBe(false)
    })
    return dialog
  }

  it('O03: judul, pesan menyebut nama sesi + sifat permanen, fokus awal Batal', async () => {
    const dialog = await bukaDialog()
    expect(within(dialog).getByRole('heading', { name: 'Hapus workout?' })).toBeTruthy()
    expect(within(dialog).getByText(/"Push Day" akan dihapus permanen/)).toBeTruthy()
    expect(within(dialog).getByText(/tidak dapat dibatalkan/)).toBeTruthy()
    // Fokus awal pada Batal, bukan aksi destruktif (§6.11 O03).
    await waitFor(() =>
      expect(document.activeElement).toBe(
        within(dialog).getByRole('button', { name: 'Batal' }),
      ),
    )
  })

  it('Batal menutup dialog tanpa memanggil API — data tetap tampil', async () => {
    const dialog = await bukaDialog()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Batal' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

    expect(h.hapus).not.toHaveBeenCalled()
    expect(screen.getByRole('heading', { name: 'Push Day' })).toBeTruthy()
    expect(screen.getByRole('region', { name: 'Total volume' })).toBeTruthy()
  })

  it('konfirmasi → hapus(id) + toast "Workout dihapus." + navigasi History', async () => {
    const dialog = await bukaDialog()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Hapus workout' }))

    expect(await screen.findByText('Workout dihapus.')).toBeTruthy()
    expect(await screen.findByText('Halaman history')).toBeTruthy()
    expect(h.hapus).toHaveBeenCalledTimes(1)
    expect(h.hapus).toHaveBeenCalledWith('sesi-1')
  })

  it('saat proses: dialog terbuka dengan "Menghapus…" + Batal disabled', async () => {
    h.hapus.mockReturnValue(new Promise(() => {})) // tak pernah selesai
    const dialog = await bukaDialog()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Hapus workout' }))

    expect(await within(dialog).findByRole('button', { name: 'Menghapus…' })).toBeTruthy()
    const batal = within(dialog).getByRole('button', { name: 'Batal' }) as HTMLButtonElement
    expect(batal.disabled).toBe(true)
    expect(screen.getByRole('heading', { name: 'Push Day' })).toBeTruthy()
  })

  it('gagal → banner + data tetap; Coba lagi → retry sukses → History', async () => {
    h.hapus
      .mockRejectedValueOnce(
        new AppError('network', 'Koneksi bermasalah. Periksa internet lalu coba lagi.'),
      )
      .mockResolvedValueOnce(undefined)
    const dialog = await bukaDialog()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Hapus workout' }))

    // Gagal: dialog tertutup, banner tampil, SELURUH data tetap (§8.8).
    expect(
      await screen.findByText('Koneksi bermasalah. Periksa internet lalu coba lagi.'),
    ).toBeTruthy()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByRole('heading', { name: 'Push Day' })).toBeTruthy()
    expect(screen.getByRole('region', { name: 'Total volume' })).toBeTruthy()

    // **Coba lagi** (§11.5) → retry → sukses → toast + History.
    fireEvent.click(screen.getByRole('button', { name: 'Coba lagi' }))
    expect(await screen.findByText('Workout dihapus.')).toBeTruthy()
    expect(await screen.findByText('Halaman history')).toBeTruthy()
    expect(h.hapus).toHaveBeenCalledTimes(2)
    expect(h.hapus).toHaveBeenNthCalledWith(1, 'sesi-1')
    expect(h.hapus).toHaveBeenNthCalledWith(2, 'sesi-1')
  })
})

describe('SessionDetailPage — hasil simpan edit (revisi T4-12 #5)', () => {
  beforeEach(() => {
    elemenScrollTerakhir = null
  })

  it('state exerciseBaru → scroll ke card index tsb (tanpa highlight)', async () => {
    buka('/workout/sesi-1', { hasilSimpanEdit: { jenis: 'exerciseBaru', index: 1 } })
    await screen.findByRole('heading', { name: 'Push Day' })

    // Efek konsumsi state jalan setelah render siap — tunggu via
    // waitFor agar tidak bergantung pada urutan flush (race).
    await waitFor(() => {
      expect(elemenScrollTerakhir?.getAttribute('data-card-exercise')).toBe('1')
    })
    // Opsi C: exercise baru → scroll SAJA, tanpa highlight cell.
    const kartu0 = screen.getAllByRole('listitem')[0]
    for (const sel of within(kartu0).getAllByText('10')) {
      expect(sel.className).not.toContain('bg-primary-soft')
    }
  })

  it('state nilaiBerubah → scroll ke card + highlight cell Reps/Beban set berubah', async () => {
    buka('/workout/sesi-1', {
      hasilSimpanEdit: { jenis: 'nilaiBerubah', index: 0, sets: [0] },
    })
    await screen.findByRole('heading', { name: 'Push Day' })

    const kartu = screen.getAllByRole('listitem')[0]
    // Scroll + highlight menyusul setelah state `sorot` ter-commit
    // — waitFor menunggu flush (race dengan efek konsumsi).
    await waitFor(() => {
      expect(elemenScrollTerakhir?.getAttribute('data-card-exercise')).toBe('0')
      // Set 1 exercise 0 (reps 10, beban 60 kg) — mobile span +
      // desktop td (D4 dua render) SAMA-SAMA disorot.
      const selReps = within(kartu).getAllByText('10')
      expect(selReps).toHaveLength(2)
      const selBeban = within(kartu).getAllByText('60 kg')
      expect(selBeban).toHaveLength(2)
      for (const sel of [...selReps, ...selBeban]) {
        expect(sel.className).toContain('bg-primary-soft')
        // Revisi user: highlight membulat — TANPA padding (ukuran sel tetap).
        expect(sel.className).toContain('rounded')
        expect(sel.className).not.toContain('px-1')
      }
    })

    // Set 2 (reps 8, beban 62,5 kg) TIDAK disorot.
    const set2 = [...within(kartu).getAllByText('8'), ...within(kartu).getAllByText('62,5 kg')]
    expect(set2.length).toBeGreaterThan(0)
    for (const sel of set2) {
      expect(sel.className).not.toContain('bg-primary-soft')
    }
  })

  it('tanpa state → tanpa scroll & tanpa highlight (perilaku lama)', async () => {
    buka()
    await screen.findByRole('heading', { name: 'Push Day' })

    expect(elemenScrollTerakhir).toBeNull()
    const kartu = screen.getAllByRole('listitem')[0]
    for (const sel of within(kartu).getAllByText('10')) {
      expect(sel.className).not.toContain('bg-primary-soft')
    }
  })
})
