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
import { AppError } from '@/lib/errors'
import type { AsyncState } from '@/hooks/useAsync'
import type { Exercise, SessionDraft } from '@/types/domain'
import { draftKey } from '@/lib/draft-storage'

const h = vi.hoisted(() => ({
  useExercises: vi.fn(),
  /** Session auth untuk draft recovery (T2-14) — diatur per test. */
  sesi: null as { user: { id: string } } | null,
  /** RPC save (T2-16) — diatur per test. */
  simpan: vi.fn(),
}))

vi.mock('@/hooks/useExercises', () => ({
  useExercises: h.useExercises,
}))

vi.mock('./api', () => ({
  saveWorkoutSession: h.simpan,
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

const data = (daftar: Exercise[]): AsyncState<Exercise[]> => ({
  data: daftar,
  loading: false,
  error: null,
  refetch: vi.fn(),
})

const buka = (path = '/workout/new') =>
  render(
    <MemoryRouter initialEntries={['/', path]}>
      <ToastProvider>
        <Routes>
          {/* Halaman tujuan untuk guard kembali (T2-15). */}
          <Route path="/" element={<p>Halaman tujuan</p>} />
          <Route path="/exercises" element={<p>Halaman exercises</p>} />
          <Route path="/workout/new" element={<WorkoutEditorPage />} />
          <Route path="/workout/:id" element={<p>Detail sesi</p>} />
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
  localStorage.clear()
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
