// ============================================================
// EVOLTRA — uji WorkoutEditorPage (UI_UX_SPEC.md §6.3/§6.4,
// backlog T2-10)
//
// useExercises di-mock (picker tidak menarik jaringan): halaman
// diuji perilaku UI — judul per mode, ringkasan derivatif (N/A
// saat tanpa external load), buka picker, pilih exercise → masuk
// daftar + toast "X ditambahkan." (§6.4), id terpakai dikirim ke
// picker. Perilaku reducer ada di editor-reducer.test.ts (29 tes);
// perilaku picker ada di ExercisePicker.test.tsx (T2-02).
// ============================================================

import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@/components/ui/Toast'
import type { AsyncState } from '@/hooks/useAsync'
import type { Exercise } from '@/types/domain'

const h = vi.hoisted(() => ({
  useExercises: vi.fn(),
}))

vi.mock('@/hooks/useExercises', () => ({
  useExercises: h.useExercises,
}))

import { WorkoutEditorPage } from './WorkoutEditorPage'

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

const data = (daftar: Exercise[]): AsyncState<Exercise[]> => ({
  data: daftar,
  loading: false,
  error: null,
  refetch: vi.fn(),
})

const buka = (path = '/workout/new') =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <ToastProvider>
        <Routes>
          <Route path="/workout/new" element={<WorkoutEditorPage />} />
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
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('WorkoutEditorPage — judul & state awal per mode (T2-10)', () => {
  it('mode create: judul "Workout Baru" + ringkasan 0/0 + Volume N/A', () => {
    buka('/workout/new')

    expect(screen.getByRole('heading', { level: 1, name: 'Workout Baru' })).toBeTruthy()
    expect(ringkasan().textContent).toContain('0 exercise')
    expect(ringkasan().textContent).toContain('0 set')
    // Tanpa external load → N/A, BUKAN 0 kg (§7.1/§7.6).
    expect(ringkasan().textContent).toContain('N/A')
    expect(ringkasan().textContent).not.toContain('0 kg')
  })

  it('mode edit: judul "Edit Workout" + state kosong (data menyusul T2-17)', () => {
    buka('/workout/abc123/edit')

    expect(screen.getByRole('heading', { level: 1, name: 'Edit Workout' })).toBeTruthy()
    expect(ringkasan().textContent).toContain('0 exercise')
    expect(ringkasan().textContent).toContain('N/A')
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

  it('edit: field nama & tanggal kosong sampai data server dimuat (T2-17)', () => {
    buka('/workout/abc123/edit')

    expect((screen.getByLabelText('Nama workout') as HTMLInputElement).value).toBe('')
    expect((screen.getByLabelText('Tanggal') as HTMLInputElement).value).toBe('')
  })

  it('mengetik nama memperbarui state editor (terhubung ke reducer §8.5)', async () => {
    const user = userEvent.setup()
    buka('/workout/new')

    const nama = screen.getByLabelText('Nama workout') as HTMLInputElement
    await user.clear(nama)
    await user.type(nama, 'Leg Day')

    expect(nama.value).toBe('Leg Day')
    // Submit valid tidak error → tidak ada alert inline.
    fireEvent.submit(nama.closest('form')!)
    expect(screen.queryAllByRole('alert')).toHaveLength(0)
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
