// ============================================================
// EVOLTRA — uji WorkoutEditorPage (UI_UX_SPEC.md §6.3/§6.4,
// backlog T2-10 … T2-17)
//
// useExercises di-mock (picker tidak menarik jaringan): halaman
// diuji perilaku UI — judul per mode, ringkasan derivatif (N/A
// saat tanpa external load), buka picker, pilih exercise → masuk
// daftar + toast "X ditambahkan." (§6.4), id terpakai dikirim ke
// picker. Perilaku reducer ada di editor-reducer.test.ts (29 tes);
// perilaku picker ada di ExercisePicker.test.tsx (T2-02).
// T2-17: `getWorkoutSession` di-mock → muat data edit (§6.6),
// skeleton saat memuat, layar **Tidak ditemukan** (§6.11) + CTA
// History, baseline = data server, dan save edit membawa `id`.
// ============================================================

import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@/components/ui/Toast'
import { AppError } from '@/lib/errors'
import type { AsyncState } from '@/hooks/useAsync'
import type { Exercise, PreviousSet, SessionDraft, WorkoutSession } from '@/types/domain'
import { draftKey } from '@/lib/draft-storage'

const h = vi.hoisted(() => ({
  useExercises: vi.fn(),
  /** Session auth untuk draft recovery (T2-14) — diatur per test. */
  sesi: null as { user: { id: string } } | null,
  /** RPC save (T2-16) — diatur per test. */
  simpan: vi.fn(),
  /** `getWorkoutSession` (T2-17, §6.6) — diatur per test. */
  muat: vi.fn(),
  /** `getPreviousSets` (T2-20, §6.5) — diatur per test. */
  riwayat: vi.fn(),
  /** `track` analytics (T4-08) — diatur per test. */
  track: vi.fn(),
}))

vi.mock('@/lib/analytics', () => ({
  track: h.track,
}))

vi.mock('@/hooks/useExercises', () => ({
  useExercises: h.useExercises,
}))

vi.mock('./api', () => ({
  saveWorkoutSession: h.simpan,
  getWorkoutSession: h.muat,
  getPreviousSets: h.riwayat,
}))

vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({
    session: h.sesi,
    loading: false,
    signIn: vi.fn(),
    signUp: vi.fn(),
    signOut: vi.fn(),
    verificationNotice: null,
  }),
}))

import { WorkoutEditorPage } from './WorkoutEditorPage'
import { draftAwal } from './editor-reducer'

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

/** Hasil RPC `get_previous_sets` (T2-20, §6.5) — 2 set sesi lalu. */
const RIWAYAT: PreviousSet[] = [
  { sessionId: 's-9', workoutDate: '2026-12-05', setNumber: 1, reps: 10, weight: 60 },
  { sessionId: 's-9', workoutDate: '2026-12-05', setNumber: 2, reps: 8, weight: 62.5 },
]

const data = (daftar: Exercise[]): AsyncState<Exercise[]> => ({
  data: daftar,
  loading: false,
  error: null,
  refetch: vi.fn(),
})

/**
 * Hasil `getWorkoutSession` (T2-17, §6.6) — bentuk camelCase dan
 * ter-sort client oleh API; halaman tinggal normalisasi + `init`.
 * `order` mengikuti DB yang 1-based (constraint `> 0`, §5.3) —
 * state editor menormalisasi ulang ke 0-based (§8.5).
 */
const SESI_EDIT: WorkoutSession = {
  id: 'sesi-edit-1',
  name: 'Push Day',
  workoutDate: '2026-12-10',
  notes: 'Catatan lama',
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

/** Draft setara `SESI_EDIT` (key `id` ikut — mode edit, §8.6). */
const DRAFT_EDIT: SessionDraft = {
  id: SESI_EDIT.id,
  name: SESI_EDIT.name,
  workoutDate: SESI_EDIT.workoutDate,
  notes: SESI_EDIT.notes ?? '',
  exercises: SESI_EDIT.exercises,
}

/** Probe route detail — menangkap `location.state` hasil simpan
 *  (revisi T4-12 #5) tanpa mengubah teks "Detail sesi" yang
 *  dipakai test lain. */
function ProbeDetail() {
  const lokasi = useLocation()
  return (
    <>
      <p>Detail sesi</p>
      <p data-testid="state-simpan">{JSON.stringify(lokasi.state)}</p>
    </>
  )
}

const buka = (path = '/workout/new') =>
  render(
    <MemoryRouter initialEntries={['/', path]}>
      <ToastProvider>
        <Routes>
          {/* Halaman tujuan untuk guard kembali (T2-15). */}
          <Route path="/" element={<p>Halaman tujuan</p>} />
          <Route path="/exercises" element={<p>Halaman exercises</p>} />
          {/* CTA "Kembali ke History" (T2-17, §6.11). */}
          <Route path="/history" element={<p>Halaman history</p>} />
          <Route path="/workout/new" element={<WorkoutEditorPage />} />
          <Route path="/workout/:id" element={<ProbeDetail />} />
          <Route path="/workout/:id/edit" element={<WorkoutEditorPage />} />
        </Routes>
      </ToastProvider>
    </MemoryRouter>,
  )

/** Klik item exercise di dalam picker yang sedang terbuka. */
const pilihDiPicker = async (user: ReturnType<typeof userEvent.setup>, nama: string) => {
  await screen.findByRole('list', { name: 'Daftar exercise' })
  await user.click(screen.getByRole('button', { name: new RegExp(`^${nama}`) }))
}

const ringkasan = () => screen.getByLabelText('Ringkasan sesi')

beforeEach(() => {
  vi.clearAllMocks()
  h.useExercises.mockReturnValue(data([BENCH, PUSHUP]))
  h.sesi = { user: { id: 'user-a' } }
  h.simpan.mockResolvedValue('uuid-tes')
  h.muat.mockResolvedValue(SESI_EDIT)
  h.riwayat.mockResolvedValue(RIWAYAT)
  h.track.mockResolvedValue(undefined)
  localStorage.clear()
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('WorkoutEditorPage — judul & state awal per mode (T2-10)', () => {
  it('mode create: judul "Workout Baru" + ringkasan 0/0 + Volume N/A', () => {
    buka('/workout/new')

    expect(screen.getByRole('heading', { level: 1, name: 'Workout Baru' })).toBeTruthy()
    // Landmark `main` (TECH_SPEC §9.5, T4-07) — editor berada di
    // luar AppLayout tetapi tetap wajib punya landmark.
    expect(document.querySelector('main#konten-utama')).not.toBeNull()
    expect(ringkasan().textContent).toContain('0 exercise')
    expect(ringkasan().textContent).toContain('0 set')
    // Tanpa external load → N/A, BUKAN 0 kg (§7.1/§7.6).
    expect(ringkasan().textContent).toContain('N/A')
    expect(ringkasan().textContent).not.toContain('0 kg')
  })

  it('mode edit: judul "Edit Workout" + skeleton memuat lalu data server terisi (T2-17)', async () => {
    buka('/workout/abc123/edit')

    // Sebelum data tiba: pengumuman status memuat (§11.3) dan form
    // BELUM dirender (tidak pernah tampil kosong).
    expect(screen.getByText('Memuat workout…')).toBeTruthy()
    expect(screen.queryByLabelText('Nama workout')).toBeNull()
    expect(h.muat).toHaveBeenCalledWith('abc123')

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Edit Workout' }),
    ).toBeTruthy()
    // Layar gagal/memuat juga memakai landmark `main` (§9.5, T4-07).
    expect(document.querySelector('main#konten-utama')).not.toBeNull()
    // Data sesi, exercise, dan set terisi benar (acceptance T2-17).
    expect((screen.getByLabelText('Nama workout') as HTMLInputElement).value).toBe('Push Day')
    expect(ringkasan().textContent).toContain('2 exercise')
    expect(ringkasan().textContent).toContain('3 set')
  })

  // Nilai default nama & tanggal create ("Workout 5 Des 2026" /
  // hari ini lokal) berada di state, belum dirender sebagai field
  // (SessionForm = T2-11) → diuji di draftAwal
  // (editor-reducer.test.ts).
})

describe('WorkoutEditorPage — SessionForm terpasang (T2-11)', () => {
  it('mode create: field nama terisi default tanggal (A1/D7) + tanggal hari ini', () => {
    buka('/workout/new')

    const nama = screen.getByLabelText('Nama workout') as HTMLInputElement
    // Pola §7.4: "Workout {d MMM yyyy}" — tanggal mesin bisa berbeda
    // per environment, jadi dicocokkan pola, bukan literal.
    expect(nama.value).toMatch(/^Workout \d{1,2} [A-Z][a-z]{2} \d{4}$/)

    const tanggal = screen.getByLabelText('Tanggal') as HTMLInputElement
    const hari = new Date()
    const pad = (n: number) => String(n).padStart(2, '0')
    const isoLokal = `${hari.getFullYear()}-${pad(hari.getMonth() + 1)}-${pad(hari.getDate())}`
    expect(tanggal.value).toBe(isoLokal)
  })

  it('edit: field nama, tanggal, catatan & set terisi dari data server (T2-17)', async () => {
    buka('/workout/abc123/edit')

    expect((await screen.findByLabelText('Nama workout') as HTMLInputElement).value).toBe(
      'Push Day',
    )
    expect((screen.getByLabelText('Tanggal') as HTMLInputElement).value).toBe('2026-12-10')
    // Catatan terisi → disclosure terbuka otomatis (§6.3).
    expect(
      (screen.getByRole('textbox', { name: /^Catatan/ }) as HTMLTextAreaElement).value,
    ).toBe('Catatan lama')

    // Exercise terurut 1. Bench → 2. Push-up; set terurut dari API.
    const daftar = screen.getByRole('list', { name: 'Exercise dalam sesi' })
    const teks = daftar.textContent ?? ''
    expect(teks.indexOf('1. Bench Press')).toBeLessThan(teks.indexOf('2. Push-up'))
    expect((screen.getAllByLabelText('Reps set 1')[0] as HTMLInputElement).value).toBe('10')
    expect((screen.getAllByLabelText('Beban (kg) set 1')[0] as HTMLInputElement).value).toBe('60')
  })

  it('mengetik nama memperbarui state editor (terhubung ke reducer §8.5)', async () => {
    const user = userEvent.setup()
    buka('/workout/new')

    const nama = screen.getByLabelText('Nama workout') as HTMLInputElement
    await user.clear(nama)
    await user.type(nama, 'Leg Day')

    expect(nama.value).toBe('Leg Day')
    // Submit dengan nama & tanggal valid → TANPA error inline
    // SessionForm (nama/tanggal); kelengkapan (0 exercise) memang
    // ditandai T2-16 di ringkasan bawah — bukan error field ini.
    fireEvent.submit(nama.closest('form')!)
    expect(screen.queryByText('Nama sesi wajib diisi.')).toBeNull()
    expect(screen.queryByText('Tanggal tidak valid.')).toBeNull()
    expect(screen.getByText('Periksa 1 field yang ditandai.')).toBeTruthy()
  })
})

describe('WorkoutEditorPage — tambah exercise dari picker (§6.4)', () => {
  it('klik Tambah Exercise → picker terbuka (dialog O01)', async () => {
    const user = userEvent.setup()
    buka()

    await user.click(screen.getByRole('button', { name: 'Tambah Exercise' }))

    expect(screen.getByRole('dialog')).toBeTruthy()
    expect(screen.getByRole('list', { name: 'Daftar exercise' })).toBeTruthy()
  })

  it('pilih exercise → masuk daftar + toast "X ditambahkan." + ringkasan naik', async () => {
    const user = userEvent.setup()
    buka()

    await user.click(screen.getByRole('button', { name: 'Tambah Exercise' }))
    await pilihDiPicker(user, 'Bench Press')

    // Sheet tertutup, exercise di akhir daftar dengan 1 set kosong.
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    const daftar = within(screen.getByRole('list', { name: 'Exercise dalam sesi' }))
    expect(daftar.getAllByRole('listitem')).toHaveLength(1)
    expect(screen.getByText(/1\. Bench Press/)).toBeTruthy()

    // D4: kartu mobile + tabel desktop = DUA render, data sama.
    expect(daftar.getAllByLabelText('Reps set 1')).toHaveLength(2)

    // Toast §6.4 langkah 5.
    expect(screen.getByText('Bench Press ditambahkan.')).toBeTruthy()

    // Ringkasan ikut berubah; set belum berisi beban → N/A.
    expect(ringkasan().textContent).toContain('1 exercise')
    expect(ringkasan().textContent).toContain('N/A')
  })

  it('exercise kedua masuk di AKHIR daftar (order bertambah)', async () => {
    const user = userEvent.setup()
    buka()

    await user.click(screen.getByRole('button', { name: 'Tambah Exercise' }))
    await pilihDiPicker(user, 'Bench Press')
    await user.click(await screen.findByRole('button', { name: 'Tambah Exercise' }))
    await pilihDiPicker(user, 'Push-up')

    const teks = screen.getByRole('list', { name: 'Exercise dalam sesi' }).textContent ?? ''
    expect(teks.indexOf('Bench Press')).toBeLessThan(teks.indexOf('Push-up'))
    expect(ringkasan().textContent).toContain('2 exercise')
    expect(ringkasan().textContent).toContain('2 set')
  })

  it('exercise yang sama boleh ditambah dua kali (Q6) + "Sudah ada di sesi ini"', async () => {
    const user = userEvent.setup()
    buka()

    await user.click(screen.getByRole('button', { name: 'Tambah Exercise' }))
    await pilihDiPicker(user, 'Bench Press')

    // Buka lagi: id yang sudah terpakai ditandai halus (§6.4).
    await user.click(await screen.findByRole('button', { name: 'Tambah Exercise' }))
    expect(await screen.findByText('Sudah ada di sesi ini')).toBeTruthy()

    await user.click(screen.getByRole('button', { name: /^Bench Press/ }))
    expect(ringkasan().textContent).toContain('2 exercise')
  })
})

describe('WorkoutEditorPage — klarifikasi workout vs exercise (revisi T4-12 #4)', () => {
  it('0 exercise → empty state di atas pemicu picker; hilang setelah exercise dipilih', async () => {
    const user = userEvent.setup()
    buka('/workout/new')

    // Empty state tampil saat daftar masih kosong.
    const kosong = screen.getByText(/Belum ada exercise — satu workout bisa memuat beberapa gerakan/)
    expect(kosong).toBeTruthy()

    // Pilih satu exercise → empty state hilang (sudah terisi).
    await user.click(screen.getByRole('button', { name: 'Tambah Exercise' }))
    await pilihDiPicker(user, 'Bench Press')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(screen.queryByText(/Belum ada exercise/)).toBeNull()
  })

  it('empty state tersembunyi saat error "0 exercise" submit tampil (maks. satu pesan)', async () => {
    const user = userEvent.setup()
    buka('/workout/new')

    // Submit tanpa exercise → error §7.3 muncul, empty state tidak dobel.
    // Header (desktop) + sticky bar (mobile) → bisa ada DUA tombol.
    await user.click(screen.getAllByRole('button', { name: /Simpan/ })[0])
    expect(await screen.findByText('Tambahkan minimal satu exercise.')).toBeTruthy()
    expect(screen.queryByText(/Belum ada exercise/)).toBeNull()
  })
})

describe('WorkoutEditorPage — hasil simpan ke Session Detail (revisi T4-12 #5)', () => {
  /** `location.state` yang diterima ProbeDetail setelah navigasi. */
  const stateSimpan = () =>
    JSON.parse(screen.getByTestId('state-simpan').textContent ?? 'null') as {
      hasilSimpanEdit?: unknown
    } | null

  const judulEdit = async () => {
    await screen.findByRole('heading', { level: 1, name: 'Edit Workout' })
  }

  it('mode edit + exercise baru → exerciseBaru di index terakhir', async () => {
    const user = userEvent.setup()
    buka('/workout/sesi-edit-1/edit')
    await judulEdit()

    // Tambah exercise ketiga (append — §6.4) + isi setnya agar valid.
    await user.click(screen.getByRole('button', { name: 'Tambah Exercise' }))
    await pilihDiPicker(user, 'Bench Press')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    const daftar = within(screen.getByRole('list', { name: 'Exercise dalam sesi' }))
    const kartuBaru = daftar.getAllByRole('listitem')[2]
    await user.type(within(kartuBaru).getAllByLabelText('Reps set 1')[0], '10')
    await user.type(within(kartuBaru).getAllByLabelText('Beban (kg) set 1')[0], '40')

    await user.click(screen.getAllByRole('button', { name: /Simpan/ })[0])
    expect(await screen.findByText('Workout tersimpan.')).toBeTruthy()
    expect(stateSimpan()).toEqual({
      hasilSimpanEdit: { jenis: 'exerciseBaru', index: 2 },
    })
  })

  it('edit nilai set → nilaiBerubah + index set yang berubah', async () => {
    const user = userEvent.setup()
    buka('/workout/sesi-edit-1/edit')
    await judulEdit()

    // Reps set pertama exercise 0: 10 → 12 (input pertama dari
    // pasangan mobile+desktop D4 — keduanya terkendali state sama).
    const reps = screen.getAllByLabelText('Reps set 1')[0]
    await user.clear(reps)
    await user.type(reps, '12')

    await user.click(screen.getAllByRole('button', { name: /Simpan/ })[0])
    expect(await screen.findByText('Workout tersimpan.')).toBeTruthy()
    expect(stateSimpan()).toEqual({
      hasilSimpanEdit: { jenis: 'nilaiBerubah', index: 0, sets: [0] },
    })
  })

  it('mode edit tanpa perubahan → tanpa state (perilaku lama)', async () => {
    const user = userEvent.setup()
    buka('/workout/sesi-edit-1/edit')
    await judulEdit()

    await user.click(screen.getAllByRole('button', { name: /Simpan/ })[0])
    expect(await screen.findByText('Workout tersimpan.')).toBeTruthy()
    expect(stateSimpan()).toBeNull()
  })

  it('mode create → tanpa state (cakupan edit saja, keputusan user)', async () => {
    const user = userEvent.setup()
    buka('/workout/new')

    await user.click(screen.getByRole('button', { name: 'Tambah Exercise' }))
    await pilihDiPicker(user, 'Bench Press')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await user.type(screen.getAllByLabelText('Reps set 1')[0], '10')
    await user.type(screen.getAllByLabelText('Beban (kg) set 1')[0], '40')

    await user.click(screen.getAllByRole('button', { name: /Simpan/ })[0])
    expect(await screen.findByText('Workout tersimpan.')).toBeTruthy()
    expect(stateSimpan()).toBeNull()
  })
})

describe('WorkoutEditorPage — aksi set (T2-13, §6.3 "Set row")', () => {
  /** Tambah "Bench Press" (weighted) lewat picker. */
  const tambahBench = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(await screen.findByRole('button', { name: 'Tambah Exercise' }))
    await pilihDiPicker(user, 'Bench Press')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  }

  const repsSet = (n: number) => screen.getAllByLabelText(`Reps set ${n}`)[0] as HTMLInputElement
  const bebanSet = (n: number) => screen.getAllByLabelText(`Beban (kg) set ${n}`)[0] as HTMLInputElement

  it('Tambah Set → baris KOSONG berikutnya, nomor urut, ringkasan naik', async () => {
    const user = userEvent.setup()
    buka()
    await tambahBench(user)

    await user.click(screen.getByRole('button', { name: 'Tambah Set' }))

    // Nomor set turunan 1..n (dua varian render → 2 elemen per nomor).
    expect(screen.getAllByLabelText('Reps set 2')).toHaveLength(2)
    expect(ringkasan().textContent).toContain('2 set')
    // Set baru KOSONG — tidak menyalin nilai otomatis (acceptance).
    expect(repsSet(2).value).toBe('')
    expect(bebanSet(2).value).toBe('')
  })

  it('Hapus set → toast "Set dihapus." + Urungkan mengembalikan nilainya', async () => {
    const user = userEvent.setup()
    buka()
    await tambahBench(user)

    await user.type(repsSet(1), '10')
    await user.type(bebanSet(1), '40')
    await user.click(screen.getByRole('button', { name: 'Tambah Set' }))
    expect(ringkasan().textContent).toContain('2 set')

    // Hapus set pertama (ikon per baris; varian mana pun).
    await user.click(screen.getAllByRole('button', { name: 'Hapus set 1' })[0])
    expect(screen.getByText('Set dihapus.')).toBeTruthy()
    expect(ringkasan().textContent).toContain('1 set')
    // Sisa set (yang tadinya kedua) kini jadi set 1 — nomor urut.
    expect(screen.queryAllByLabelText('Reps set 2')).toHaveLength(0)

    // Undo (§11: 5 detik) mengembalikan set beserta nilainya.
    await user.click(screen.getByRole('button', { name: 'Urungkan' }))
    expect(ringkasan().textContent).toContain('2 set')
    expect(repsSet(1).value).toBe('10')
    expect(bebanSet(1).value).toBe('40')
    expect(repsSet(2).value).toBe('')
  })

  it('Salin set terakhir → set baru berisi nilai & dapat diedit terpisah', async () => {
    const user = userEvent.setup()
    buka()
    await tambahBench(user)

    // Sebelum ada nilai: tombol tidak dirender (§6.3).
    expect(screen.queryByRole('button', { name: 'Salin set terakhir' })).toBeNull()

    await user.type(repsSet(1), '10')
    await user.type(bebanSet(1), '40')
    await user.click(screen.getByRole('button', { name: 'Salin set terakhir' }))

    // Set baru (nomor 2) menyalin reps + beban, lalu dapat diedit.
    expect(repsSet(2).value).toBe('10')
    expect(bebanSet(2).value).toBe('40')
    expect(ringkasan().textContent).toContain('2 set')
    expect(ringkasan().textContent).toContain('800 kg') // 2 × (40 × 10)

    await user.clear(repsSet(2))
    await user.type(repsSet(2), '8')
    expect(repsSet(1).value).toBe('10') // set asli tidak ikut berubah
    expect(ringkasan().textContent).toContain('720 kg') // 40×10 + 40×8
  })

  it('Salin set terakhir pada bodyweight → tanpa field beban, volume tetap N/A', async () => {
    const user = userEvent.setup()
    buka()
    await tambahBench(user)
    await user.click(await screen.findByRole('button', { name: 'Tambah Exercise' }))
    await pilihDiPicker(user, 'Push-up')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

    const blokBw = within(
      screen.getByRole('heading', { level: 2, name: '2. Push-up' }).closest('li')!,
    )
    // Belum ada nilai → tanpa tombol salin.
    expect(blokBw.queryByRole('button', { name: 'Salin set terakhir' })).toBeNull()

    await user.type(blokBw.getAllByLabelText('Reps set 1')[0] as HTMLInputElement, '15')
    await user.click(blokBw.getByRole('button', { name: 'Salin set terakhir' }))

    // Set baru menyalin reps; tanpa kolom/field beban (§7.7) dan
    // volume N/A (weight dipaksa 0 saat salin).
    expect(blokBw.getAllByLabelText('Reps set 2')).toHaveLength(2)
    expect((blokBw.getAllByLabelText('Reps set 2')[0] as HTMLInputElement).value).toBe('15')
    expect(blokBw.queryAllByLabelText(/^Beban \(kg\)/)).toHaveLength(0)
    expect(blokBw.getByTestId('volume-exercise').textContent).toBe('N/A')
    expect(ringkasan().textContent).toContain('3 set') // Bench 1 + Push-up 2
  })
})

describe('WorkoutEditorPage — draft storage & pemulihan (T2-14, §8.6)', () => {
  const DRAFT_A: SessionDraft = {
    name: 'Push Day',
    workoutDate: '2026-12-01',
    notes: 'dari kemarin',
    exercises: [],
  }
  const key = () => draftKey('user-a', 'new')
  const nama = () => screen.getByLabelText('Nama workout') as HTMLInputElement
  const banner = () => screen.queryByText('Draft ditemukan.')
  /** Tunggu lewat debounce autosave 500 ms (§8.6). */
  const tungguAutosave = (ms = 650) => new Promise((resolve) => setTimeout(resolve, ms))

  it('autosave debounce 500 ms → draft tersimpan saat mengetik & pulih setelah reload', async () => {
    const user = userEvent.setup()
    const pertama = buka()

    await user.clear(nama())
    await user.type(nama(), 'Push Day')
    await tungguAutosave()

    const tersimpan = JSON.parse(localStorage.getItem(key()) ?? 'null') as SessionDraft | null
    expect(tersimpan?.name).toBe('Push Day')
    expect(tersimpan?.exercises).toEqual([])

    // "Reload": mount ulang → draft valid ≠ baseline → banner (§6.5).
    pertama.unmount()
    buka()
    expect(banner()).toBeTruthy()
    expect(nama().value).not.toBe('Push Day') // menunggu keputusan, form belum diubah

    await user.click(screen.getByRole('button', { name: 'Lanjutkan' }))
    expect(banner()).toBeNull()
    expect(nama().value).toBe('Push Day')
    expect(localStorage.getItem(key())).not.toBeNull() // draft tetap ada selama mengetik
  })

  it('Buang → O04 konfirmasi → draft dihapus, form tetap baseline (§6.5)', async () => {
    localStorage.setItem(key(), JSON.stringify(DRAFT_A))
    const user = userEvent.setup()
    buka()
    expect(banner()).toBeTruthy()

    await user.click(screen.getByRole('button', { name: 'Buang' }))
    // O04 — Buang draft (§6.5: Buang membuka O04).
    expect(screen.getByText('Catatan yang belum disimpan akan hilang.')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Buang draft' }))

    expect(banner()).toBeNull()
    expect(screen.queryByText('Catatan yang belum disimpan akan hilang.')).toBeNull()
    expect(localStorage.getItem(key())).toBeNull()
    // Form tidak di-reset paksa — tetap baseline (tidak ada isi draft).
    expect(nama().value).not.toBe('Push Day')
  })

  it('draft identik baseline (bukan perubahan nyata) → tanpa banner & key dibersihkan', () => {
    localStorage.setItem(key(), JSON.stringify(draftAwal('create')))

    buka()

    expect(banner()).toBeNull()
    expect(localStorage.getItem(key())).toBeNull()
  })

  it('draft user A TIDAK dipulihkan untuk user B dan dihapus (§8.6)', () => {
    localStorage.setItem(key(), JSON.stringify(DRAFT_A))
    h.sesi = { user: { id: 'user-b' } }

    buka()

    expect(banner()).toBeNull()
    expect(localStorage.getItem(key())).toBeNull()
    // Draft user B sendiri tidak tersentuh.
    localStorage.setItem(draftKey('user-b', 'new'), JSON.stringify(DRAFT_A))
    buka()
    expect(localStorage.getItem(draftKey('user-b', 'new'))).not.toBeNull()
  })

  it('saat banner ditawarkan, autosave tidak menimpa/menghapus draft sebelum keputusan', async () => {
    localStorage.setItem(key(), JSON.stringify(DRAFT_A))

    buka()
    expect(banner()).toBeTruthy()

    await tungguAutosave(700)

    expect(localStorage.getItem(key())).not.toBeNull()
    expect(banner()).toBeTruthy()
  })

  it('localStorage diblokir → editor tetap berfungsi tanpa draft (§8.6)', async () => {
    const spy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('storage diblokir')
    })
    const user = userEvent.setup()

    buka()
    expect(nama().value).toBeTruthy() // form tampil normal
    expect(banner()).toBeNull() // tanpa draft, tanpa crash

    await user.clear(nama())
    await user.type(nama(), 'Push Day')
    expect(nama().value).toBe('Push Day') // mengetik tetap jalan

    spy.mockRestore()
  })
})

describe('WorkoutEditorPage — unsaved guard & O05 (T2-15, §8.9)', () => {
  const nama = () => screen.getByLabelText('Nama workout') as HTMLInputElement
  const dialogO05 = () => screen.queryByText('Meninggalkan halaman?')
  const key = () => draftKey('user-a', 'new')
  const tungguAutosave = (ms = 650) => new Promise((resolve) => setTimeout(resolve, ms))

  it('tanpa perubahan → tombol Kembali langsung keluar, tanpa dialog', async () => {
    const user = userEvent.setup()
    buka()

    await user.click(screen.getByRole('button', { name: 'Kembali' }))

    expect(dialogO05()).toBeNull()
    expect(screen.getByText('Halaman tujuan')).toBeTruthy()
    expect(screen.queryByRole('heading', { level: 1, name: 'Workout Baru' })).toBeNull()
  })

  it('ada perubahan → O05; "Tetap di sini" → tetap di editor, input utuh', async () => {
    const user = userEvent.setup()
    buka()
    await user.clear(nama())
    await user.type(nama(), 'Push Day')

    await user.click(screen.getByRole('button', { name: 'Kembali' }))
    expect(dialogO05()).toBeTruthy()
    expect(screen.getByText('Anda memiliki perubahan yang belum disimpan.')).toBeTruthy()

    await user.click(screen.getByRole('button', { name: 'Tetap di sini' }))

    expect(dialogO05()).toBeNull()
    expect(screen.queryByText('Halaman tujuan')).toBeNull()
    expect(screen.getByRole('heading', { level: 1, name: 'Workout Baru' })).toBeTruthy()
    expect(nama().value).toBe('Push Day') // input dipertahankan
  })

  it('"Buang perubahan" → draft terhapus & navigasi dilanjutkan', async () => {
    const user = userEvent.setup()
    buka()
    await user.clear(nama())
    await user.type(nama(), 'Push Day')
    await tungguAutosave()
    expect(localStorage.getItem(key())).not.toBeNull() // autosave menulis dulu

    await user.click(screen.getByRole('button', { name: 'Kembali' }))
    await user.click(screen.getByRole('button', { name: 'Buang perubahan' }))

    expect(dialogO05()).toBeNull()
    expect(screen.getByText('Halaman tujuan')).toBeTruthy()
    expect(localStorage.getItem(key())).toBeNull()
  })

  it('refresh/close tab: beforeunload diblokir hanya saat ada perubahan', () => {
    const tembak = () => {
      const event = new Event('beforeunload', { cancelable: true })
      window.dispatchEvent(event)
      return event.defaultPrevented
    }

    buka()
    expect(tembak()).toBe(false)

    fireEvent.change(nama(), { target: { value: 'Ada Perubahan' } })
    expect(tembak()).toBe(true)
  })

  it('tanpa perubahan → tautan "Kelola exercise" pindah langsung (tanpa O05)', async () => {
    const user = userEvent.setup()
    vi.spyOn(window, 'open').mockReturnValue(null)
    buka()

    await user.click(screen.getByRole('button', { name: 'Tambah Exercise' }))
    await screen.findByRole('list', { name: 'Daftar exercise' })
    await user.click(screen.getByRole('link', { name: 'Kelola exercise →' }))

    expect(screen.getByText('Halaman exercises')).toBeTruthy()
    expect(dialogO05()).toBeNull()
  })

  it('ada perubahan → tautan "Kelola exercise" menampilkan O05 dulu (§8.9)', async () => {
    const user = userEvent.setup()
    vi.spyOn(window, 'open').mockReturnValue(null)
    buka()
    await user.clear(nama())
    await user.type(nama(), 'Push Day')

    await user.click(screen.getByRole('button', { name: 'Tambah Exercise' }))
    await screen.findByRole('list', { name: 'Daftar exercise' })
    await user.click(screen.getByRole('link', { name: 'Kelola exercise →' }))

    expect(dialogO05()).toBeTruthy()
    expect(screen.queryByText('Halaman exercises')).toBeNull()

    await user.click(screen.getByRole('button', { name: 'Buang perubahan' }))
    expect(screen.getByText('Halaman exercises')).toBeTruthy()
  })
})

describe('WorkoutEditorPage — save flow (T2-16, §8.7)', () => {
  const nama = () => screen.getByLabelText('Nama workout') as HTMLInputElement
  const key = () => draftKey('user-a', 'new')
  /** Header (desktop) + sticky bar (mobile) → bisa ada DUA tombol. */
  const tombolSimpan = () => screen.getAllByRole('button', { name: /Simpan (Workout|Perubahan)/ })
  const containerBawah = () => document.querySelector('.fixed.inset-x-0.bottom-0')
  const tungguAutosave = (ms = 650) => new Promise((resolve) => setTimeout(resolve, ms))

  /** Isi sesi valid:1 exercise + set1 terisi (reps 10, beban 40). */
  const isiSesiValid = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(screen.getByRole('button', { name: 'Tambah Exercise' }))
    await pilihDiPicker(user, 'Bench Press')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await user.type(screen.getAllByLabelText('Reps set 1')[0] as HTMLInputElement, '10')
    await user.type(screen.getAllByLabelText('Beban (kg) set 1')[0] as HTMLInputElement, '40')
  }

  it('save sukses → RPC, toast "Workout tersimpan.", navigasi detail, draft terhapus', async () => {
    const user = userEvent.setup()
    buka()
    await isiSesiValid(user)

    await user.click(tombolSimpan()[0]) // header desktop

    expect(await screen.findByText('Workout tersimpan.')).toBeTruthy()
    expect(h.simpan).toHaveBeenCalledTimes(1)
    const payload = h.simpan.mock.calls[0][0] as SessionDraft
    expect(payload.name).toMatch(/^Workout \d{1,2} [A-Z][a-z]{2} \d{4}$/)
    expect(payload.exercises[0].exerciseId).toBe('e-bench')
    expect(payload.exercises[0].sets).toHaveLength(1)
    expect(payload.exercises[0].sets[0]).toMatchObject({ reps: 10, weight: 40 })

    // Navigasi ke detail (§8.7#5) + draft dihapus (§8.6).
    expect(screen.getByText('Detail sesi')).toBeTruthy()
    expect(localStorage.getItem(key())).toBeNull()
  })

  it('save gagal → banner + "Coba lagi", form & draft dipertahankan (§8.7#6)', async () => {
    const user = userEvent.setup()
    h.simpan.mockRejectedValue(
      new AppError('network', 'Koneksi bermasalah. Periksa internet lalu coba lagi.'),
    )
    buka()
    await isiSesiValid(user)
    await user.clear(nama())
    await user.type(nama(), 'Push Day')

    await user.click(tombolSimpan()[0])

    expect(
      await screen.findByText('Koneksi bermasalah. Periksa internet lalu coba lagi.'),
    ).toBeTruthy()
    const cobaLagi = screen.getByRole('button', { name: 'Coba lagi' })
    expect(cobaLagi).toBeTruthy()
    // TIDAK reset form, TIDAK pindah halaman (§8.7#6).
    expect(nama().value).toBe('Push Day')
    expect(screen.queryByText('Detail sesi')).toBeNull()
    expect(screen.getByRole('list', { name: 'Exercise dalam sesi' })).toBeTruthy()

    // Draft tidak dihapus — autosave menulis ulang isi yang sama.
    await tungguAutosave()
    expect(localStorage.getItem(key())).not.toBeNull()

    // **Coba lagi** → submit ulang, kini sukses.
    h.simpan.mockClear()
    h.simpan.mockResolvedValue('uuid-coba-lagi')
    await user.click(cobaLagi)
    expect(await screen.findByText('Workout tersimpan.')).toBeTruthy()
    expect(h.simpan).toHaveBeenCalledTimes(1)
  })

  it('klik Simpan beruntun saat RPC berjalan → hanya 1 panggilan (§8.7#7)', async () => {
    const user = userEvent.setup()
    let selesai: (id: string) => void = () => {}
    h.simpan.mockReturnValue(
      new Promise<string>((resolve) => {
        selesai = resolve
      }),
    )
    buka()
    await isiSesiValid(user)

    const [header, bar] = tombolSimpan()
    fireEvent.click(header)
    fireEvent.click(bar)
    fireEvent.click(header)
    expect(h.simpan).toHaveBeenCalledTimes(1)

    selesai('uuid-tunggu')
    expect(await screen.findByText('Workout tersimpan.')).toBeTruthy()
    expect(h.simpan).toHaveBeenCalledTimes(1)
  })

  it('tanpa exercise → ditolak dengan pesan jelas + ringkasan "Periksa 1 field"', async () => {
    const user = userEvent.setup()
    buka()

    await user.click(tombolSimpan()[0])

    expect(await screen.findByText('Tambahkan minimal satu exercise.')).toBeTruthy()
    expect(screen.getByText('Periksa 1 field yang ditandai.')).toBeTruthy()
    expect(h.simpan).not.toHaveBeenCalled()
    // Fokus ke pemicu Tambah Exercise (§7.3 "Fokus error").
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Tambah Exercise' })),
    )
  })

  it('exercise tanpa set → ditolak "Setiap exercise minimal memiliki satu set."', async () => {
    const user = userEvent.setup()
    buka()
    await user.click(screen.getByRole('button', { name: 'Tambah Exercise' }))
    await pilihDiPicker(user, 'Bench Press')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    // Hapus satu-satunya set → exercise jadi tanpa set.
    await user.click(screen.getAllByRole('button', { name: 'Hapus set 1' })[0])

    await user.click(tombolSimpan()[0])

    expect(await screen.findByText('Setiap exercise minimal memiliki satu set.')).toBeTruthy()
    expect(screen.getByText('Periksa 1 field yang ditandai.')).toBeTruthy()
    expect(h.simpan).not.toHaveBeenCalled()
  })

  it('sticky save bar (D8): ringkasan + Simpan full width mobile; desktop simpan di header', () => {
    buka()

    const bar = containerBawah()?.querySelector('.md\\:hidden')
    expect(bar).toBeTruthy()
    expect(bar?.querySelector('[aria-label="Ringkasan sesi"]')?.textContent).toContain('0 exercise')
    const tombolBar = bar?.querySelector('button')
    expect(tombolBar?.textContent).toBe('Simpan Workout')
    expect(tombolBar?.className).toContain('w-full') // full width (wireframe §6.3)

    // Desktop: tombol simpan di header (D8) — dua varian, dua elemen.
    const header = document.querySelector('header')!
    const tombolHeader = [...header.querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === 'Simpan Workout',
    )
    expect(tombolHeader).toBeTruthy()
    expect(tombolSimpan()).toHaveLength(2)
  })

  it('O05 aksi "Simpan" → dialog tutup + validasi jalan di form (§6.11)', async () => {
    const user = userEvent.setup()
    buka()
    await user.clear(nama())
    await user.type(nama(), 'Push Day')

    await user.click(screen.getByRole('button', { name: 'Kembali' }))
    expect(screen.getByText('Meninggalkan halaman?')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Simpan' })).toBeTruthy()

    await user.click(screen.getByRole('button', { name: 'Simpan' }))

    // Dialog tertutup, masih di editor; validasi penuh berjalan →
    // ringkasan error (0 exercise), RPC belum dipanggil.
    expect(screen.queryByText('Meninggalkan halaman?')).toBeNull()
    expect(screen.getByRole('heading', { level: 1, name: 'Workout Baru' })).toBeTruthy()
    expect(screen.getByText('Periksa 1 field yang ditandai.')).toBeTruthy()
    expect(h.simpan).not.toHaveBeenCalled()
    expect(nama().value).toBe('Push Day') // input utuh
  })
})

describe('WorkoutEditorPage — mode edit (T2-17, §6.6/§6.11)', () => {
  const nama = () => screen.getByLabelText('Nama workout') as HTMLInputElement
  const keyEdit = () => draftKey('user-a', 'abc123')
  const tungguAutosave = (ms = 650) => new Promise((resolve) => setTimeout(resolve, ms))

  it('baseline = data server: tanpa perubahan → Kembali langsung tanpa O05', async () => {
    const user = userEvent.setup()
    buka('/workout/abc123/edit')
    await screen.findByLabelText('Nama workout')

    await user.click(screen.getByRole('button', { name: 'Kembali' }))

    expect(screen.queryByText('Meninggalkan halaman?')).toBeNull()
    expect(screen.getByText('Halaman tujuan')).toBeTruthy()
  })

  it('ubah reps → baru ada perubahan → O05 "Meninggalkan halaman?"', async () => {
    const user = userEvent.setup()
    buka('/workout/abc123/edit')
    const reps = await screen.findAllByLabelText('Reps set 1')

    await user.clear(reps[0] as HTMLInputElement)
    await user.type(reps[0] as HTMLInputElement, '12')

    await user.click(screen.getByRole('button', { name: 'Kembali' }))

    expect(screen.getByText('Meninggalkan halaman?')).toBeTruthy()
    expect(nama().value).toBe('Push Day') // data server tetap di form
  })

  it('simpan edit → RPC membawa id sesi + draft :sessionId dihapus (§8.7)', async () => {
    const user = userEvent.setup()
    buka('/workout/abc123/edit')
    await screen.findByLabelText('Nama workout')

    await user.click(screen.getAllByRole('button', { name: 'Simpan Perubahan' })[0])

    expect(await screen.findByText('Workout tersimpan.')).toBeTruthy()
    expect(h.simpan).toHaveBeenCalledTimes(1)
    const payload = h.simpan.mock.calls[0][0] as SessionDraft
    expect(payload.id).toBe('sesi-edit-1') // id terisi → RPC mengganti child atomik
    expect(payload.name).toBe('Push Day')
    expect(payload.exercises).toHaveLength(2)
    expect(screen.getByText('Detail sesi')).toBeTruthy()
    // Draft edit (key `:{sessionId}` §8.6) bersih setelah sukses.
    await tungguAutosave()
    expect(localStorage.getItem(keyEdit())).toBeNull()
  })

  it('sesi tidak ada / bukan milik akun → layar Tidak ditemukan + CTA History (§6.11)', async () => {
    const user = userEvent.setup()
    h.muat.mockRejectedValue(
      new AppError('not_found', 'Data tidak ditemukan atau bukan milik Anda.'),
    )
    buka('/workout/tidak-ada/edit')

    expect(
      await screen.findByRole('heading', { level: 2, name: 'Workout tidak ditemukan' }),
    ).toBeTruthy()
    expect(
      screen.getByText('Data mungkin sudah dihapus atau bukan milik akun ini.'),
    ).toBeTruthy()
    // Tanpa detail teknis/URL (§6.11) dan form tidak ikut dirender.
    expect(screen.queryByLabelText('Nama workout')).toBeNull()
    expect(screen.queryByText(/PGRST/)).toBeNull()

    await user.click(screen.getByRole('button', { name: 'Kembali ke History' }))
    expect(screen.getByText('Halaman history')).toBeTruthy()
  })

  it('gagal muat (jaringan) → banner ramah + **Coba lagi** memuat ulang', async () => {
    const user = userEvent.setup()
    h.muat.mockRejectedValue(
      new AppError('network', 'Koneksi bermasalah. Periksa internet lalu coba lagi.'),
    )
    buka('/workout/abc123/edit')

    expect(
      await screen.findByText('Koneksi bermasalah. Periksa internet lalu coba lagi.'),
    ).toBeTruthy()
    expect(h.muat).toHaveBeenCalledTimes(1)
    expect(screen.queryByLabelText('Nama workout')).toBeNull()

    h.muat.mockResolvedValue(SESI_EDIT)
    await user.click(screen.getByRole('button', { name: 'Coba lagi' }))

    expect(await screen.findByLabelText('Nama workout')).toBeTruthy()
    expect(h.muat).toHaveBeenCalledTimes(2)
  })

  it('Coba lagi muat → banner TETAP + tombol loading selama retry; sukses → hilang (§11.9, T4-06)', async () => {
    const user = userEvent.setup()
    // Retry yang belum selesai (promise ditahan) → banner wajib tetap
    // tampil dengan tombol loading, bukan menghilang (§11.9).
    let selesai: (s: typeof SESI_EDIT) => void = () => {}
    h.muat
      .mockRejectedValueOnce(
        new AppError('network', 'Koneksi bermasalah. Periksa internet lalu coba lagi.'),
      )
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            selesai = resolve
          }),
      )
    buka('/workout/abc123/edit')

    expect(
      await screen.findByText('Koneksi bermasalah. Periksa internet lalu coba lagi.'),
    ).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Coba lagi' }))

    const tombol = await screen.findByRole('button', { name: 'Coba lagi' })
    // Efek muat (`epochMuat` → `statusMuat: 'memuat'`) baru diproses
    // render berikutnya — tunggu hingga tombol benar-benar loading.
    await waitFor(() => expect(tombol.getAttribute('aria-busy')).toBe('true'))
    expect(screen.getByText('Koneksi bermasalah. Periksa internet lalu coba lagi.')).toBeTruthy()

    // Retry sukses → banner hilang, form tampil.
    selesai(SESI_EDIT)
    expect(await screen.findByLabelText('Nama workout')).toBeTruthy()
    expect(screen.queryByText('Koneksi bermasalah. Periksa internet lalu coba lagi.')).toBeNull()
  })

  it('draft edit ≠ baseline data server → banner §6.5 pada key `:{sessionId}`', async () => {
    localStorage.setItem(keyEdit(), JSON.stringify({ ...DRAFT_EDIT, name: 'Draft Edit' }))
    const user = userEvent.setup()
    buka('/workout/abc123/edit')

    // Banner muncul SETELAH baseline terisi (bukan dari state kosong).
    expect(await screen.findByText('Draft ditemukan.')).toBeTruthy()
    expect(nama().value).toBe('Push Day') // menunggu keputusan, form belum diubah

    await user.click(screen.getByRole('button', { name: 'Lanjutkan' }))
    expect(screen.queryByText('Draft ditemukan.')).toBeNull()
    expect(nama().value).toBe('Draft Edit')
  })
})

describe('WorkoutEditorPage — copy previous O02 (T2-20, §6.5)', () => {
  /** Tambah "Bench Press" (weighted) lewat picker. */
  const tambahBench = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(await screen.findByRole('button', { name: 'Tambah Exercise' }))
    await pilihDiPicker(user, 'Bench Press')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  }

  const repsSet = (n: number) => screen.getAllByLabelText(`Reps set ${n}`)[0] as HTMLInputElement
  const bebanSet = (n: number) =>
    screen.getAllByLabelText(`Beban (kg) set ${n}`)[0] as HTMLInputElement

  const bukaModalSalin = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(await screen.findByRole('button', { name: 'Salin dari sesi sebelumnya' }))
    return screen.findByRole('dialog')
  }

  it('alur penuh: preview → Salin 2 set → mengganti + toast → peringatan D9 → edit hasil', async () => {
    const user = userEvent.setup()
    buka()
    await tambahBench(user)

    // Buka O02 → preview tanggal + seluruh set sesi terakhir (§6.5).
    const dialog = await bukaModalSalin(user)
    expect(within(dialog).getByText('Terakhir: 5 Des 2026')).toBeTruthy()
    expect(within(dialog).getByRole('button', { name: 'Salin 2 set' })).toBeTruthy()
    // Set aktif masih KOSONG → tanpa peringatan D9.
    expect(within(dialog).queryByText('Set saat ini akan diganti.')).toBeNull()

    await user.click(within(dialog).getByRole('button', { name: 'Salin 2 set' }))

    // Sukses: modal tutup + toast §6.5 + seluruh set DIGANTI (D9).
    expect(await screen.findByText('2 set disalin dari 5 Des 2026.')).toBeTruthy()
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(repsSet(1).value).toBe('10')
    expect(bebanSet(1).value).toBe('60')
    expect(screen.getAllByLabelText('Reps set 2')).toHaveLength(2) // 2 set, dua varian D4
    expect(bebanSet(2).value).toBe('62.5')

    // Edit hasil salinan — tidak ada yang terkunci (§6.5).
    await user.clear(repsSet(1))
    await user.type(repsSet(1), '12')
    expect(repsSet(1).value).toBe('12')

    // Buka lagi: set sudah berisi → peringatan D9 tampil.
    const dialog2 = await bukaModalSalin(user)
    expect(await within(dialog2).findByText('Set saat ini akan diganti.')).toBeTruthy()
    await user.click(within(dialog2).getByRole('button', { name: 'Batal' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(h.riwayat).toHaveBeenCalledWith('e-bench')
  })

  it('tanpa riwayat → "Belum ada riwayat…" + Tutup; data tidak berubah', async () => {
    h.riwayat.mockResolvedValue([])
    const user = userEvent.setup()
    buka()
    await tambahBench(user)

    const dialog = await bukaModalSalin(user)
    expect(within(dialog).getByText('Belum ada riwayat untuk exercise ini')).toBeTruthy()
    expect(
      within(dialog).getByText('Catat set pertama Anda secara manual.'),
    ).toBeTruthy()

    const tombolTutup = within(dialog).getAllByRole('button', { name: 'Tutup' })
    await user.click(tombolTutup[tombolTutup.length - 1])
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

    // Tidak ada salin — set tetap 1 baris kosong.
    expect(repsSet(1).value).toBe('')
    expect(screen.queryByText('1 set disalin')).toBeNull()
  })

  it('error memuat → "Riwayat gagal dimuat." + Coba lagi; EDITOR tetap terbuka', async () => {
    h.riwayat
      .mockRejectedValueOnce(new AppError('network', 'Koneksi bermasalah.'))
      .mockResolvedValue(RIWAYAT)
    const user = userEvent.setup()
    buka()
    await tambahBench(user)

    const dialog = await bukaModalSalin(user)
    expect(await within(dialog).findByText('Riwayat gagal dimuat.')).toBeTruthy()
    // Tidak menutup editor/form (acceptance T2-20).
    expect(screen.getByLabelText('Nama workout')).toBeTruthy()

    await user.click(within(dialog).getByRole('button', { name: 'Coba lagi' }))
    expect(await within(dialog).findByText('Terakhir: 5 Des 2026')).toBeTruthy()
  })
})

// ============================================================
// Analytics (T4-08, TECH_SPEC §11.2) — event terpicu, props
// minimal TANPA PII, dan fire-and-forget (track tidak di-await
// pada alur save).
// ============================================================
describe('WorkoutEditorPage — analytics (T4-08)', () => {
  const tombolSimpan = () => screen.getAllByRole('button', { name: /Simpan (Workout|Perubahan)/ })
  const tambahBench = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(await screen.findByRole('button', { name: 'Tambah Exercise' }))
    await pilihDiPicker(user, 'Bench Press')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  }
  const propsDari = (event: string) =>
    (h.track.mock.calls.find((c) => c[0] === event) ?? [])[1] as
      | Record<string, unknown>
      | undefined

  it('mount mode create → workout_started (sekali, tanpa props)', () => {
    buka('/workout/new')

    expect(h.track).toHaveBeenCalledWith('workout_started')
    expect(h.track).toHaveBeenCalledTimes(1)
  })

  it('mount mode edit → TANPA workout_started', async () => {
    buka('/workout/sesi-edit-1/edit')

    await screen.findByRole('heading', { level: 1, name: 'Edit Workout' })
    expect(h.track).not.toHaveBeenCalledWith('workout_started')
  })

  it('pilih exercise → exercise_added {category} — tanpa nama exercise (no PII)', async () => {
    const user = userEvent.setup()
    buka()
    await tambahBench(user)

    expect(h.track).toHaveBeenCalledWith('exercise_added', { category: 'weight_training' })
    expect(Object.keys(propsDari('exercise_added') ?? {})).toEqual(['category'])
  })

  it('Tambah Set → set_logged {trackingType} — tanpa nilai beban/reps (no PII)', async () => {
    const user = userEvent.setup()
    buka()
    await tambahBench(user)

    await user.click(screen.getByRole('button', { name: 'Tambah Set' }))

    expect(h.track).toHaveBeenCalledWith('set_logged', { trackingType: 'weighted' })
    expect(Object.keys(propsDari('set_logged') ?? {})).toEqual(['trackingType'])
  })

  it('save sukses create → workout_saved {exerciseCount, setCount, isEdit:false} + FIRE-AND-FORGET', async () => {
    const user = userEvent.setup()
    // track yang TIDAK PERNAH selesai → navigasi tidak boleh menunggunya.
    h.track.mockReturnValue(new Promise(() => {}))
    buka()
    await tambahBench(user)
    await user.type(screen.getAllByLabelText('Reps set 1')[0] as HTMLInputElement, '10')
    await user.type(screen.getAllByLabelText('Beban (kg) set 1')[0] as HTMLInputElement, '40')

    await user.click(tombolSimpan()[0])

    // Save tetap selesai walau insert analytics masih tertunda.
    expect(await screen.findByText('Workout tersimpan.')).toBeTruthy()
    expect(screen.getByText('Detail sesi')).toBeTruthy()
    expect(h.track).toHaveBeenCalledWith('workout_saved', {
      exerciseCount: 1,
      setCount: 1,
      isEdit: false,
    })
    expect(Object.keys(propsDari('workout_saved') ?? {})).toEqual([
      'exerciseCount',
      'setCount',
      'isEdit',
    ])
  })

  it('save sukses edit → workout_saved isEdit:true (tanpa PII — nama/beban tidak ikut)', async () => {
    const user = userEvent.setup()
    buka('/workout/sesi-edit-1/edit')
    await screen.findByRole('heading', { level: 1, name: 'Edit Workout' })

    await user.click(tombolSimpan()[0])

    expect(await screen.findByText('Workout tersimpan.')).toBeTruthy()
    expect(h.track).toHaveBeenCalledWith('workout_saved', {
      exerciseCount: 2,
      setCount: 3,
      isEdit: true,
    })
    const props = propsDari('workout_saved') ?? {}
    expect(props).not.toHaveProperty('name')
    expect(props).not.toHaveProperty('notes')
    expect(JSON.stringify(props)).not.toMatch(/Push Day|Catatan/)
  })

  it('save GAGAL → workout_saved TIDAK terpicu', async () => {
    const user = userEvent.setup()
    h.simpan.mockRejectedValue(
      new AppError('network', 'Koneksi bermasalah. Periksa internet lalu coba lagi.'),
    )
    buka()
    await tambahBench(user)
    await user.type(screen.getAllByLabelText('Reps set 1')[0] as HTMLInputElement, '10')
    await user.type(screen.getAllByLabelText('Beban (kg) set 1')[0] as HTMLInputElement, '40')

    await user.click(tombolSimpan()[0])

    expect(
      await screen.findByText('Koneksi bermasalah. Periksa internet lalu coba lagi.'),
    ).toBeTruthy()
    expect(h.track).not.toHaveBeenCalledWith('workout_saved', expect.anything())
  })
})
