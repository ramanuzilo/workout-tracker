// ============================================================
// EVOLTRA — integration test alur logging inti
// (TECH_SPEC.md §12.2, backlog T2-21)
//
// Satu file menggerakkan `<App />` PENUH (HashRouter + AuthProvider
// + route map §8.1) untuk skenario inti §12.2 yang relevan Fase 2:
// - login → dashboard tampil
// - buat sesi 2 set → save → navigasi detail, data tampil
// - save gagal (mock reject) → form tetap berisi input + banner retry
// - copy previous → nilai terisi (termasuk tanggal sesi sumber) dan
//   bisa diedit
// - tiga tracking type: `weighted` (alur buat sesi), `bodyweight`
//   (field beban tidak dirender, tersimpan 0), `weighted_bodyweight`
//   (beban opsional, kosong tersimpan 0)
// - isolasi draft: draft user A tidak dipulihkan saat user B login
//   di browser yang sama (§8.6) dan key milik A dihapus
// - delete → dialog konfirmasi O03 → item hilang
// - Exercise Library: tambah custom → muncul di daftar DAN picker;
//   edit nama → riwayat tetap terhubung (id sama, nama live join);
//   hapus → hilang dari daftar dan picker
// - Exercise Library: nama duplikat (bawaan) → error inline,
//   form tidak menutup
//
// Strategi mock (tanpa jaringan, deterministik, urutan-acak aman):
// - `@/lib/supabase` → auth saja (pola `App.test.tsx`): getSession,
//   onAuthStateChange, signInWithPassword (menyalakan listener).
// - `@/features/workouts/api` → backend in-memory (Map sesi) yang
//   meniru kontrak §6.3/§6.4: save mengembalikan id, get me-resolve
//   `exercise` LIVE dari daftar exercise (meniru join DB — inilah
//   yang membuat "edit nama → riwayat tetap terhubung" bisa diuji),
//   delete menghapus baris, getPreviousSets fixture riwayat.
// - `@/features/exercises/api` → backend in-memory yang mempertahankan
//   kontrak nyata (termasuk `PESAN_EXERCISE` via importOriginal):
//   unique check `lower(btrim(name))`, urutan A–Z, filter
//   search/category/ownership, `isExerciseUsed`.
// - Hook NYATA (useExercises, useExerciseMutations, useAuth,
//   invalidation, reducer editor, halaman) yang dijalankan penuh —
//   perbedaan dari unit test per komponen.
// ============================================================

import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type * as ApiOlahraga from '@/features/exercises/api'
import { AppError } from '@/lib/errors'
import type {
  Exercise,
  ExerciseInput,
  PreviousSet,
  SessionDraft,
  WorkoutSession,
} from '@/types/domain'

const h = vi.hoisted(() => ({
  // --- auth (@/lib/supabase) ---
  listeners: [] as Array<(event: string, session: unknown) => void>,
  unsubscribe: vi.fn(),
  getSession: vi.fn(),
  signInWithPassword: vi.fn(),
  // --- backend in-memory workouts api ---
  simpan: vi.fn(),
  muat: vi.fn(),
  hapus: vi.fn(),
  riwayat: vi.fn(),
  sesiStore: new Map<string, WorkoutSession>(),
  urut: 0,
  // --- backend in-memory exercises api ---
  daftar: [] as Exercise[],
  terpakai: new Set<string>(),
  urutEx: 0,
}))

vi.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: h.getSession,
      onAuthStateChange: vi.fn(
        (cb: (event: string, session: unknown) => void) => {
          h.listeners.push(cb)
          return { data: { subscription: { unsubscribe: h.unsubscribe } } }
        },
      ),
      signInWithPassword: h.signInWithPassword,
    },
  },
}))

vi.mock('@/features/workouts/api', () => ({
  saveWorkoutSession: h.simpan,
  getWorkoutSession: h.muat,
  deleteWorkoutSession: h.hapus,
  getPreviousSets: h.riwayat,
}))

// Backend exercise in-memory: kontrak §6.3 dipertahankan (duplikat
// memakai `lower(btrim(name))`, pesan asli via importOriginal).
vi.mock('@/features/exercises/api', async (importOriginal) => {
  const asli = await importOriginal<typeof ApiOlahraga>()
  const { AppError } = await import('@/lib/errors')

  const kunci = (nama: string) => nama.trim().toLowerCase()
  const bentrok = (nama: string, kecualiId?: string) =>
    h.daftar.find((e) => e.id !== kecualiId && kunci(e.name) === kunci(nama))

  return {
    ...asli,
    listExercises: async (opts?: {
      search?: string
      category?: string
      ownership?: string
    }) => {
      let hasil = [...h.daftar]
      const s = opts?.search?.trim().toLowerCase()
      if (s) hasil = hasil.filter((e) => e.name.toLowerCase().includes(s))
      if (opts?.category) hasil = hasil.filter((e) => e.category === opts.category)
      if (opts?.ownership === 'builtin') hasil = hasil.filter((e) => !e.isCustom)
      if (opts?.ownership === 'custom') hasil = hasil.filter((e) => e.isCustom)
      return hasil.sort((a, b) => a.name.localeCompare(b.name))
    },
    createExercise: async (input: ExerciseInput) => {
      if (bentrok(input.name)) {
        throw new AppError('validation', asli.PESAN_EXERCISE.namaDuplikat)
      }
      h.urutEx += 1
      const baru: Exercise = {
        id: `c-${h.urutEx}`,
        name: input.name.trim(),
        category: input.category,
        trackingType: input.trackingType,
        isCustom: true,
      }
      h.daftar.push(baru)
      return baru
    },
    updateExercise: async (id: string, input: ExerciseInput) => {
      const ada = h.daftar.find((e) => e.id === id)
      if (!ada) throw new AppError('not_found', 'Exercise tidak ditemukan.')
      if (bentrok(input.name, id)) {
        throw new AppError('validation', asli.PESAN_EXERCISE.namaDuplikat)
      }
      Object.assign(ada, {
        name: input.name.trim(),
        category: input.category,
        trackingType: input.trackingType,
      })
      return ada
    },
    deleteExercise: async (id: string) => {
      const i = h.daftar.findIndex((e) => e.id === id)
      if (i < 0) throw new AppError('not_found', 'Exercise tidak ditemukan.')
      h.daftar.splice(i, 1)
    },
    isExerciseUsed: async (id: string) => h.terpakai.has(id),
  }
})

import App from '@/App'
import { PESAN_EXERCISE } from '@/features/exercises/api'
import { SESI } from '@/test/fixtures'

// ------------------------------------------------------------
// Fixture
// ------------------------------------------------------------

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

/** `weighted_bodyweight` — beban opsional (§7.7). */
const CARRY: Exercise = {
  id: 'e-carry',
  name: 'Plate Carry',
  category: 'weight_training',
  trackingType: 'weighted_bodyweight',
  isCustom: false,
}

/** Sesi sumber copy previous: 5 Des 2026, 2 set (§12.2). */
const RIWAYAT: PreviousSet[] = [
  { sessionId: 's-9', workoutDate: '2026-12-05', setNumber: 1, reps: 10, weight: 60 },
  { sessionId: 's-9', workoutDate: '2026-12-05', setNumber: 2, reps: 8, weight: 62.5 },
]

/** Session Supabase untuk user B (u2) — isolasi draft §8.6. */
const SESI_B = {
  access_token: 'token-b',
  user: { id: 'u2', email: 'beda@contoh.com' },
}

/** Session Supabase milik `SESI` = user u1 (fixture). */

// ------------------------------------------------------------
// Helper
// ------------------------------------------------------------

/** Buka aplikasi pada route hash (pola `App.test.tsx`). */
function buka(hash: string) {
  window.location.hash = hash
  return render(<App />)
}

/** Input set (dua varian render D4 → ambil yang pertama, pola editor test). */
const repsSet = (n: number) =>
  screen.getAllByLabelText(`Reps set ${n}`)[0] as HTMLInputElement
const bebanSet = (n: number) =>
  screen.getAllByLabelText(`Beban (kg) set ${n}`)[0] as HTMLInputElement

/** Klik "Tambah Exercise" lalu pilih item di picker O01. */
async function tambahDiPicker(
  user: ReturnType<typeof userEvent.setup>,
  nama: string,
) {
  await user.click(screen.getByRole('button', { name: 'Tambah Exercise' }))
  const daftar = await screen.findByRole('list', { name: 'Daftar exercise' })
  await user.click(within(daftar).getByRole('button', { name: new RegExp(`^${nama}`) }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
}

/** Tombol simpan (header desktop + bar mobile — dua varian D8). */
const tombolSimpan = () =>
  screen.getAllByRole('button', { name: /Simpan (Workout|Perubahan)/ })

/** Isi sesi valid 1 exercise (weighted) — pola editor test. */
async function isiBench(user: ReturnType<typeof userEvent.setup>) {
  await tambahDiPicker(user, 'Bench Press')
  await user.type(repsSet(1), '10')
  await user.type(bebanSet(1), '60')
}

/** Buka form O07 (Tambah Exercise) dari halaman library. */
async function bukaFormTambah(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getAllByRole('button', { name: 'Tambah Exercise' })[0])
  return await screen.findByRole('dialog')
}

/**
 * Isi radio kategori + tipe tracking (wajib, tanpa default §9.3).
 * Query via role `radio` + awalan teks: label tracking ikut memuat
 * teks helper (§9.3) sehingga accessible name-nya lebih panjang.
 */
async function pilihKategoriTracking(
  user: ReturnType<typeof userEvent.setup>,
  sheet: HTMLElement,
  kategori: string,
  tracking: string,
) {
  await user.click(within(sheet).getByRole('radio', { name: new RegExp(`^${kategori}`) }))
  await user.click(within(sheet).getByRole('radio', { name: new RegExp(`^${tracking}`) }))
}

beforeEach(() => {
  vi.clearAllMocks()
  h.listeners.length = 0
  h.urut = 0
  h.urutEx = 0
  h.sesiStore.clear()
  h.terpakai.clear()
  h.daftar.splice(0, h.daftar.length, BENCH, PUSHUP, CARRY)
  localStorage.clear()
  window.location.hash = '#/'

  // Default: belum login.
  h.getSession.mockResolvedValue({ data: { session: null } })

  // Login: hanya akun uji yang dikenal; sukses → listener SIGNED_IN.
  h.signInWithPassword.mockImplementation(
    async ({ email, password }: { email: string; password: string }) => {
      if (email !== 'user1@example.com' || password !== 'Qwerty123') {
        return { data: { session: null }, error: { message: 'Invalid login credentials' } }
      }
      const sesi = SESI
      for (const cb of h.listeners) cb('SIGNED_IN', sesi)
      return { data: { session: sesi, user: sesi.user }, error: null }
    },
  )

  // Backend workouts in-memory (kontrak §6.3/§6.4).
  h.simpan.mockImplementation(async (draft: SessionDraft) => {
    h.urut += 1
    const id = `sesi-${h.urut}`
    h.sesiStore.set(id, {
      id,
      name: draft.name,
      workoutDate: draft.workoutDate,
      notes: draft.notes.trim() ? draft.notes : null,
      exercises: draft.exercises.map((e, i) => ({
        exerciseId: e.exerciseId,
        order: i + 1,
        sets: e.sets.map((s, j) => ({ setNumber: j + 1, reps: s.reps, weight: s.weight })),
      })),
    })
    return id
  })
  // Join LIVE ke daftar exercise (meniru query embed §6.6) — inilah
  // yang membuktikan "edit nama → riwayat tetap terhubung".
  h.muat.mockImplementation(async (id: string) => {
    const sesi = h.sesiStore.get(id)
    if (!sesi) throw new AppError('not_found', 'Sesi workout tidak ditemukan.')
    return {
      ...sesi,
      exercises: sesi.exercises.map((e) => ({
        ...e,
        exercise: h.daftar.find((x) => x.id === e.exerciseId) ?? undefined,
      })),
    }
  })
  h.hapus.mockImplementation(async (id: string) => {
    h.sesiStore.delete(id)
  })
  h.riwayat.mockResolvedValue(RIWAYAT)
})

// ============================================================
// 1. Login → dashboard
// ============================================================

describe('alur logging — login → dashboard (§12.2)', () => {
  it('login form sukses → diarahkan ke Dashboard', async () => {
    const user = userEvent.setup()
    buka('#/')

    expect(await screen.findByRole('heading', { level: 1, name: 'EVOLTRA' })).toBeTruthy()
    expect(window.location.hash).toBe('#/login')

    await user.type(screen.getByLabelText('Email'), 'user1@example.com')
    await user.type(screen.getByLabelText('Password'), 'Qwerty123')
    // Toggle mode "Masuk" (type=button) dan submit berbagi label —
    // ambil yang submit (pola CDP: button[type=submit]).
    const submit = screen
      .getAllByRole('button', { name: 'Masuk' })
      .find((b) => b.getAttribute('type') === 'submit')
    expect(submit).toBeTruthy()
    await user.click(submit!)

    expect(await screen.findByRole('heading', { level: 1, name: 'Dashboard' })).toBeTruthy()
    expect(window.location.hash).toBe('#/')
    expect(screen.queryByRole('heading', { level: 1, name: 'EVOLTRA' })).toBeNull()
  })
})

// ============================================================
// 2. Buat sesi 2 set → save → detail
// ============================================================

describe('alur logging — buat sesi 2 set → detail (§12.2)', () => {
  it('pilih exercise, isi 2 set, save → navigasi detail, data tampil', async () => {
    h.getSession.mockResolvedValue({ data: { session: SESI } })
    const user = userEvent.setup()
    buka('#/workout/new')

    await screen.findByRole('heading', { level: 1, name: 'Workout Baru' })
    // Beri nama eksplisit agar assertion detail deterministik
    // (h1 konten = nama sesi, §6.6 — "Detail Workout" hanya state loading).
    const nama = screen.getByLabelText('Nama workout') as HTMLInputElement
    await user.clear(nama)
    await user.type(nama, 'Push Day')
    await isiBench(user)
    await user.click(screen.getByRole('button', { name: 'Tambah Set' }))
    await user.type(repsSet(2), '8')
    await user.type(bebanSet(2), '62.5')

    await user.click(tombolSimpan()[0])

    expect(await screen.findByText('Workout tersimpan.')).toBeTruthy()
    expect(window.location.hash).toBe('#/workout/sesi-1')
    expect(await screen.findByRole('heading', { level: 1, name: 'Push Day' })).toBeTruthy()

    // Data tampil di detail (§6.6): exercise + volume + jumlah set.
    // Volume identik di kartu total & kartu exercise → pakai getAll.
    const ul = screen.getByRole('list', { name: 'Exercise dalam sesi' })
    expect(within(ul).getByText('1. Bench Press')).toBeTruthy()
    expect(screen.getAllByText('1.100 kg').length).toBeGreaterThan(0) // 10×60 + 8×62,5
    expect(screen.getAllByText('2 set').length).toBeGreaterThan(0)

    // Payload tersimpan persis (backend in-memory = kontrak §6.4).
    const tersimpan = h.sesiStore.get('sesi-1')
    expect(tersimpan?.exercises[0].sets.map((s) => [s.reps, s.weight])).toEqual([
      [10, 60],
      [8, 62.5],
    ])
  })
})

// ============================================================
// 3. Save gagal → input dipertahankan + banner retry
// ============================================================

describe('alur logging — save gagal (§12.2, §8.7#6)', () => {
  it('RPC reject → banner error + Coba lagi, input tetap, tetap di editor', async () => {
    h.getSession.mockResolvedValue({ data: { session: SESI } })
    h.simpan.mockRejectedValueOnce(new AppError('network', 'Koneksi bermasalah.'))
    const user = userEvent.setup()
    buka('#/workout/new')

    await screen.findByRole('heading', { level: 1, name: 'Workout Baru' })
    await isiBench(user)
    await user.click(tombolSimpan()[0])

    // Banner retry tampil dengan pesan ramah (tanpa teks mentah).
    expect(await screen.findByText('Koneksi bermasalah.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Coba lagi' })).toBeTruthy()

    // Form tetap berisi input pengguna (§2.2: jangan hapus saat gagal).
    expect(repsSet(1).value).toBe('10')
    expect(bebanSet(1).value).toBe('60')
    expect(window.location.hash).toBe('#/workout/new')
    expect(h.sesiStore.size).toBe(0)
  })
})

// ============================================================
// 4. Copy previous → nilai + tanggal + editable
// ============================================================

describe('alur logging — copy previous (§12.2, O02/D9)', () => {
  it('Salin {n} set → nilai terisi + tanggal sesi sumber + bisa diedit', async () => {
    h.getSession.mockResolvedValue({ data: { session: SESI } })
    const user = userEvent.setup()
    buka('#/workout/new')

    await screen.findByRole('heading', { level: 1, name: 'Workout Baru' })
    await tambahDiPicker(user, 'Bench Press')

    await user.click(
      await screen.findByRole('button', { name: 'Salin dari sesi sebelumnya' }),
    )
    const dialog = await screen.findByRole('dialog')

    // Tanggal sesi sumber selalu terlihat (§6.5).
    expect(await within(dialog).findByText('Terakhir: 5 Des 2026')).toBeTruthy()
    await user.click(within(dialog).getByRole('button', { name: 'Salin 2 set' }))

    expect(await screen.findByText('2 set disalin dari 5 Des 2026.')).toBeTruthy()
    expect(h.riwayat).toHaveBeenCalledWith('e-bench')

    // Nilai terisi (2 set terganti, D9)…
    expect(repsSet(1).value).toBe('10')
    expect(bebanSet(1).value).toBe('60')
    expect(repsSet(2).value).toBe('8')
    expect(bebanSet(2).value).toBe('62.5')

    // …dan hasil salinan bisa diedit (§6.5).
    await user.clear(repsSet(1))
    await user.type(repsSet(1), '12')
    expect(repsSet(1).value).toBe('12')
  })
})

// ============================================================
// 5+6. Tiga tracking type (weighted diuji alur buat sesi #2)
// ============================================================

describe('alur logging — tracking type (§7.7, §12.2)', () => {
  it('bodyweight → field beban TIDAK dirender dan tersimpan 0', async () => {
    h.getSession.mockResolvedValue({ data: { session: SESI } })
    const user = userEvent.setup()
    buka('#/workout/new')

    await screen.findByRole('heading', { level: 1, name: 'Workout Baru' })
    await tambahDiPicker(user, 'Push-up')

    // Field beban tidak dirender untuk bodyweight (§7.7).
    expect(screen.queryAllByLabelText('Beban (kg) set 1')).toHaveLength(0)

    await user.type(repsSet(1), '10')
    await user.click(tombolSimpan()[0])

    expect(await screen.findByText('Workout tersimpan.')).toBeTruthy()
    expect(h.sesiStore.get('sesi-1')?.exercises[0].sets[0]).toMatchObject({
      reps: 10,
      weight: 0,
    })
  })

  it('weighted_bodyweight → beban opsional; kosong tersimpan 0', async () => {
    h.getSession.mockResolvedValue({ data: { session: SESI } })
    const user = userEvent.setup()
    buka('#/workout/new')

    await screen.findByRole('heading', { level: 1, name: 'Workout Baru' })
    await tambahDiPicker(user, 'Plate Carry')

    // Field beban ADA tapi opsional (§7.7).
    expect(screen.getAllByLabelText('Beban (kg) set 1').length).toBeGreaterThan(0)

    await user.type(repsSet(1), '10') // beban dibiarkan kosong
    await user.click(tombolSimpan()[0])

    expect(await screen.findByText('Workout tersimpan.')).toBeTruthy()
    expect(h.sesiStore.get('sesi-1')?.exercises[0].sets[0]).toMatchObject({
      reps: 10,
      weight: 0,
    })
  })
})

// ============================================================
// 7. Isolasi draft antar user (§8.6)
// ============================================================

describe('alur logging — isolasi draft A/B (§8.6, §12.2)', () => {
  it('draft user A tidak dipulihkan untuk user B dan key-nya dihapus', async () => {
    // Draft milik user A (u1) tertinggal di perangkat bersama.
    const draftA: SessionDraft = {
      name: 'Draft Milik A',
      workoutDate: '2026-12-01',
      notes: 'catatan rahasia A',
      exercises: [],
    }
    localStorage.setItem('workout-draft:v1:u1:new', JSON.stringify(draftA))

    // Browser yang sama kini login sebagai user B (u2).
    h.getSession.mockResolvedValue({ data: { session: SESI_B } })
    buka('#/workout/new')

    await screen.findByRole('heading', { level: 1, name: 'Workout Baru' })

    // Draft A tidak ditawarkan (tanpa banner) dan tidak dipulihkan.
    expect(screen.queryByText('Draft ditemukan.')).toBeNull()
    const nama = screen.getByLabelText('Nama workout') as HTMLInputElement
    expect(nama.value).not.toBe('Draft Milik A')
    expect(nama.value).toMatch(/^Workout /)

    // Key milik user A dihapus dari perangkat bersama (§8.6).
    // Pembersihan berjalan di effect setelah `userId` siap (auth
    // resolve async) → tunggu daripada meng-assert sinkron; jika
    // pembersihan tidak pernah terjadi, waitFor tetap GAGAL.
    await waitFor(() =>
      expect(localStorage.getItem('workout-draft:v1:u1:new')).toBeNull(),
    )
  })
})

// ============================================================
// 8. Delete → dialog konfirmasi → item hilang
// ============================================================

describe('alur logging — delete workout (§12.2, O03/§8.8)', () => {
  it('Hapus workout → dialog O03 → konfirmasi → sesi hilang + navigasi', async () => {
    h.sesiStore.set('sesi-uji', {
      id: 'sesi-uji',
      name: 'Push Day',
      workoutDate: '2026-12-17',
      notes: null,
      exercises: [
        { exerciseId: 'e-bench', order: 1, sets: [{ setNumber: 1, reps: 10, weight: 60 }] },
      ],
    })
    h.getSession.mockResolvedValue({ data: { session: SESI } })
    const user = userEvent.setup()
    buka('#/workout/sesi-uji')

    // Tunggu konten siap (h1 konten = nama sesi; tombol Hapus hanya
    // ada di state `siap`, §6.6) — deterministik vs race skeleton.
    expect(await screen.findByRole('button', { name: 'Hapus workout' })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Hapus workout' }))

    // Dialog konfirmasi menyebut nama + sifat permanen (§8.8).
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByRole('heading', { name: 'Hapus workout?' })).toBeTruthy()
    expect(within(dialog).getByText(/akan dihapus permanen/)).toBeTruthy()

    // Konfirmasi "armed" (setTimeout 0) sebelum bisa diklik (T1-12).
    // Catatan: tanpa jest-dom (§3.3) → cek properti `disabled` langsung.
    const konfirm = within(dialog).getByRole('button', {
      name: 'Hapus workout',
    }) as HTMLButtonElement
    await waitFor(() => expect(konfirm.disabled).toBe(false))
    await user.click(konfirm)

    expect(await screen.findByText('Workout dihapus.')).toBeTruthy()
    expect(window.location.hash).toBe('#/history')
    expect(h.sesiStore.has('sesi-uji')).toBe(false)
  })
})

// ============================================================
// 9. Exercise Library: tambah → daftar + picker
// ============================================================

describe('alur logging — exercise library: tambah (§12.2, O07)', () => {
  it('tambah custom exercise → muncul di daftar DAN di picker editor', async () => {
    h.getSession.mockResolvedValue({ data: { session: SESI } })
    const user = userEvent.setup()
    buka('#/exercises')

    await screen.findByRole('heading', { level: 1, name: 'Exercise' })
    const sheet = await bukaFormTambah(user)
    await user.type(within(sheet).getByLabelText('Nama exercise'), 'Z Press')
    await pilihKategoriTracking(user, sheet, 'Weight training', 'Berbeban')
    await user.click(within(sheet).getByRole('button', { name: 'Simpan Exercise' }))

    expect(await screen.findByText('Exercise ditambahkan.')).toBeTruthy()
    expect((await screen.findAllByText('Z Press')).length).toBeGreaterThan(0)
    expect(h.daftar.some((e) => e.name === 'Z Press' && e.isCustom)).toBe(true)

    // Sumber data yang sama dipakai picker O01 di editor.
    window.location.hash = '#/workout/new'
    await screen.findByRole('heading', { level: 1, name: 'Workout Baru' })
    await user.click(screen.getByRole('button', { name: 'Tambah Exercise' }))
    const daftar = await screen.findByRole('list', { name: 'Daftar exercise' })
    expect(within(daftar).getByRole('button', { name: /^Z Press/ })).toBeTruthy()
  })
})

// ============================================================
// 10. Exercise Library: edit nama → riwayat tetap terhubung
// ============================================================

describe('alur logging — exercise library: edit nama (§12.2, O07)', () => {
  it('rename custom → daftar + riwayat (sesi lama) memakai nama baru, id sama', async () => {
    const ZPRESS: Exercise = {
      id: 'c-1',
      name: 'Z Press',
      category: 'weight_training',
      trackingType: 'weighted',
      isCustom: true,
    }
    h.daftar.push(ZPRESS)
    h.terpakai.add('c-1') // dipakai sesi → radio tracking terkunci (§9.3)
    h.sesiStore.set('sesi-z', {
      id: 'sesi-z',
      name: 'Old Session',
      workoutDate: '2026-12-10',
      notes: null,
      exercises: [
        { exerciseId: 'c-1', order: 1, sets: [{ setNumber: 1, reps: 5, weight: 20 }] },
      ],
    })
    h.getSession.mockResolvedValue({ data: { session: SESI } })
    const user = userEvent.setup()
    buka('#/exercises')

    await screen.findByRole('heading', { level: 1, name: 'Exercise' })
    await user.click(await screen.findByRole('button', { name: 'Aksi Z Press' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Edit' }))

    const sheet = await screen.findByRole('dialog')
    const input = within(sheet).getByLabelText('Nama exercise') as HTMLInputElement
    expect(input.value).toBe('Z Press')
    await user.clear(input)
    await user.type(input, 'Z Press Baru')
    await user.click(within(sheet).getByRole('button', { name: 'Simpan Perubahan' }))

    expect(await screen.findByText('Perubahan exercise tersimpan.')).toBeTruthy()
    expect((await screen.findAllByText('Z Press Baru')).length).toBeGreaterThan(0)
    // Id tidak berubah → referensi riwayat tidak putus (§6.3).
    expect(h.daftar.find((e) => e.id === 'c-1')?.name).toBe('Z Press Baru')

    // Sesi lama (riwayat) tetap terhubung: nama baru tampil di detail
    // (h1 konten = nama sesi; `findByText` menunggu konten siap).
    window.location.hash = '#/workout/sesi-z'
    expect(await screen.findByText('1. Z Press Baru')).toBeTruthy()
  })
})

// ============================================================
// 11. Exercise Library: hapus → hilang dari daftar + picker
// ============================================================

describe('alur logging — exercise library: hapus (§12.2, O08)', () => {
  it('hapus custom → konfirmasi → hilang dari daftar dan dari picker', async () => {
    const YPRESS: Exercise = {
      id: 'c-2',
      name: 'Y Press',
      category: 'weight_training',
      trackingType: 'weighted',
      isCustom: true,
    }
    h.daftar.push(YPRESS) // tidak dipakai → Hapus aktif
    h.getSession.mockResolvedValue({ data: { session: SESI } })
    const user = userEvent.setup()
    buka('#/exercises')

    await screen.findByRole('heading', { level: 1, name: 'Exercise' })
    await user.click(await screen.findByRole('button', { name: 'Aksi Y Press' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Hapus' }))

    const dialog = await screen.findByRole('dialog')
    expect(
      within(dialog).getByRole('heading', { name: "Hapus exercise 'Y Press'?" }),
    ).toBeTruthy()
    const konfirm = within(dialog).getByRole('button', {
      name: 'Hapus exercise',
    }) as HTMLButtonElement
    await waitFor(() => expect(konfirm.disabled).toBe(false))
    await user.click(konfirm)

    expect(await screen.findByText('Exercise dihapus.')).toBeTruthy()
    expect(h.daftar.some((e) => e.id === 'c-2')).toBe(false)
    await waitFor(() => expect(screen.queryByText('Y Press')).toBeNull())

    // Hilang juga dari picker O01.
    window.location.hash = '#/workout/new'
    await screen.findByRole('heading', { level: 1, name: 'Workout Baru' })
    await user.click(screen.getByRole('button', { name: 'Tambah Exercise' }))
    const daftar = await screen.findByRole('list', { name: 'Daftar exercise' })
    expect(within(daftar).queryByRole('button', { name: /^Y Press/ })).toBeNull()
  })
})

// ============================================================
// 12. Exercise Library: nama duplikat → error inline, form tetap
// ============================================================

describe('alur logging — exercise library: nama duplikat (§12.2, O07)', () => {
  it('nama duplikat bawaan → error inline + form TIDAK menutup', async () => {
    h.getSession.mockResolvedValue({ data: { session: SESI } })
    const user = userEvent.setup()
    buka('#/exercises')

    await screen.findByRole('heading', { level: 1, name: 'Exercise' })
    const sheet = await bukaFormTambah(user)
    // Case-insensitive + abaikan spasi tepi (§6.3 lower(btrim(name))).
    await user.type(within(sheet).getByLabelText('Nama exercise'), ' bench press ')
    await pilihKategoriTracking(user, sheet, 'Weight training', 'Berbeban')
    await user.click(within(sheet).getByRole('button', { name: 'Simpan Exercise' }))

    // Error inline di field nama; form tidak menutup (§6.12 O07).
    expect(await within(sheet).findByText(PESAN_EXERCISE.namaDuplikat)).toBeTruthy()
    expect(within(sheet).getByLabelText('Nama exercise')).toBeTruthy()
    expect(screen.getByRole('dialog')).toBeTruthy()
    // Tidak ada custom baru yang tersimpan.
    expect(h.daftar.filter((e) => e.isCustom)).toHaveLength(0)
  })
})
