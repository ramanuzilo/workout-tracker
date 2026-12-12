// ============================================================
// EVOLTRA — uji ExerciseFormSheet / O07 (UI_UX_SPEC.md §6.12
// "Form tambah/edit — O07", TECH_SPEC.md §9.3, backlog T2-05)
//
// API di-mock: form diuji perilaku UI — validasi inline (nama
// 2–60, kategori/tracking wajib), duplikat nama tetap terbuka
// dengan error inline, banner saat gagal simpan, kunci tipe
// tracking bila sudah dipakai, konfirmasi "Buang perubahan?",
// Esc, dan toast sukses. Perilaku query API diuji di
// `features/exercises/api.test.ts`.
// ============================================================

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@/components/ui/Toast'
import { AppError } from '@/lib/errors'
import type { Exercise } from '@/types/domain'
import { PESAN_EXERCISE } from '@/features/exercises/api'
import type * as ApiOlahraga from '@/features/exercises/api'

const h = vi.hoisted(() => ({
  createExercise: vi.fn(),
  updateExercise: vi.fn(),
  deleteExercise: vi.fn(),
  isExerciseUsed: vi.fn(),
}))

vi.mock('@/features/exercises/api', async (importOriginal) => ({
  ...(await importOriginal<typeof ApiOlahraga>()),
  createExercise: h.createExercise,
  updateExercise: h.updateExercise,
  deleteExercise: h.deleteExercise,
  isExerciseUsed: h.isExerciseUsed,
}))

import { ExerciseFormSheet } from './ExerciseFormSheet'

const CUSTOM: Exercise = {
  id: 'c1',
  name: 'Cable Fly',
  category: 'weight_training',
  trackingType: 'weighted',
  isCustom: true,
}

const buka = (exercise: Exercise | null = null) => {
  const onClose = vi.fn()
  render(
    <ToastProvider>
      <ExerciseFormSheet open exercise={exercise} onClose={onClose} />
    </ToastProvider>,
  )
  return { onClose }
}

const namaInput = () => screen.getByLabelText('Nama exercise') as HTMLInputElement

/** Isi form sampai valid: nama + kategori + tipe tracking. */
const isiValid = async (
  user: ReturnType<typeof userEvent.setup>,
  nama = 'Cable Fly',
) => {
  await user.type(namaInput(), nama)
  await user.click(screen.getByRole('radio', { name: 'Weight training' }))
  await user.click(screen.getByRole('radio', { name: /volume dihitung/ }))
}

const radioKategori = (label: string) => screen.getByRole('radio', { name: label })
const semuaRadioTracking = () => screen.getAllByRole('radio', { name: /field beban|volume dihitung|opsional/ })

beforeEach(() => {
  vi.clearAllMocks()
  h.createExercise.mockResolvedValue(CUSTOM)
  h.updateExercise.mockResolvedValue(CUSTOM)
  h.isExerciseUsed.mockResolvedValue(false)
})

// ------------------------------------------------------------
// Tambah
// ------------------------------------------------------------

describe('ExerciseFormSheet — tambah (§6.12 O07)', () => {
  it('submit valid → createExercise dengan nama dirapikan + toast + form menutup', async () => {
    const user = userEvent.setup()
    const { onClose } = buka()

    await isiValid(user, '  Cable Fly  ')
    await user.click(screen.getByRole('button', { name: 'Simpan Exercise' }))

    await waitFor(() => expect(h.createExercise).toHaveBeenCalledTimes(1))
    expect(h.createExercise).toHaveBeenCalledWith({
      name: 'Cable Fly',
      category: 'weight_training',
      trackingType: 'weighted',
    })
    expect(screen.getByText('Exercise ditambahkan.')).toBeTruthy()
    expect(onClose).toHaveBeenCalledTimes(1)
    // Tidak ada pesan error tersisa.
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('nama kosong → error inline "Nama exercise wajib diisi." + fokus ke field', async () => {
    const user = userEvent.setup()
    const { onClose } = buka()

    await user.click(screen.getByRole('button', { name: 'Simpan Exercise' }))

    expect(screen.getByText('Nama exercise wajib diisi.')).toBeTruthy()
    expect(document.activeElement).toBe(namaInput())
    expect(h.createExercise).not.toHaveBeenCalled()
    expect(onClose).not.toHaveBeenCalled()
    expect(screen.getByRole('dialog', { name: 'Tambah Exercise' })).toBeTruthy()
  })

  it('nama 1 karakter → ditolak inline (minimal 2)', async () => {
    const user = userEvent.setup()
    buka()

    await isiValid(user, 'A')

    await user.click(screen.getByRole('button', { name: 'Simpan Exercise' }))

    expect(screen.getByText('Nama exercise minimal 2 karakter.')).toBeTruthy()
    expect(h.createExercise).not.toHaveBeenCalled()
  })

  it('nama > 60 karakter → ditolak inline (maksimal 60)', () => {
    buka()

    fireEvent.change(namaInput(), { target: { value: 'x'.repeat(61) } })
    fireEvent.click(screen.getByRole('button', { name: 'Simpan Exercise' }))

    expect(screen.getByText('Nama exercise maksimal 60 karakter.')).toBeTruthy()
    expect(h.createExercise).not.toHaveBeenCalled()
  })

  it('kategori belum dipilih → "Pilih kategori exercise." + fokus ke radio pertama', async () => {
    const user = userEvent.setup()
    buka()

    await user.type(namaInput(), 'Cable Fly')
    await user.click(screen.getByRole('button', { name: 'Simpan Exercise' }))

    expect(screen.getByText('Pilih kategori exercise.')).toBeTruthy()
    expect(document.activeElement).toBe(radioKategori('Weight training'))
    expect(h.createExercise).not.toHaveBeenCalled()
  })

  it('tipe tracking belum dipilih → "Pilih tipe tracking." + fokus ke radio pertama', async () => {
    const user = userEvent.setup()
    buka()

    await user.type(namaInput(), 'Cable Fly')
    await user.click(screen.getByRole('radio', { name: 'Weight training' }))
    await user.click(screen.getByRole('button', { name: 'Simpan Exercise' }))

    expect(screen.getByText('Pilih tipe tracking.')).toBeTruthy()
    expect(document.activeElement).toBe(
      screen.getByRole('radio', { name: /volume dihitung/ }),
    )
    expect(h.createExercise).not.toHaveBeenCalled()
  })

  it('duplikat nama → error inline, form TETAP terbuka, tidak ada toast', async () => {
    const user = userEvent.setup()
    h.createExercise.mockRejectedValue(
      new AppError('validation', PESAN_EXERCISE.namaDuplikat),
    )
    const { onClose } = buka()

    await isiValid(user, 'Bench Press')
    await user.click(screen.getByRole('button', { name: 'Simpan Exercise' }))

    await waitFor(() => expect(screen.getByText(PESAN_EXERCISE.namaDuplikat)).toBeTruthy())
    // Tampil TEPAT SEKALI (inline di bawah nama) — bukan juga sebagai
    // banner; dan form tidak ditutup (§6.12: "Jangan menutup form").
    expect(screen.getAllByText(PESAN_EXERCISE.namaDuplikat)).toHaveLength(1)
    expect(onClose).not.toHaveBeenCalled()
    expect(screen.getByRole('dialog', { name: 'Tambah Exercise' })).toBeTruthy()
    expect(document.activeElement).toBe(namaInput())
    // Input dipertahankan.
    expect(namaInput().value).toBe('Bench Press')
    expect(screen.queryByText('Exercise ditambahkan.')).toBeNull()
  })

  it('gagal simpan (bukan duplikat) → banner di dalam form + input dipertahankan', async () => {
    const user = userEvent.setup()
    h.createExercise.mockRejectedValue(
      new AppError('network', 'Koneksi bermasalah. Periksa internet lalu coba lagi.'),
    )
    const { onClose } = buka()

    await isiValid(user, 'Cable Fly')
    await user.click(screen.getByRole('button', { name: 'Simpan Exercise' }))

    await waitFor(() =>
      expect(
        screen.getByText('Koneksi bermasalah. Periksa internet lalu coba lagi.'),
      ).toBeTruthy(),
    )
    expect(onClose).not.toHaveBeenCalled()
    expect(namaInput().value).toBe('Cable Fly')
    expect(screen.queryByText('Exercise ditambahkan.')).toBeNull()
  })
})

// ------------------------------------------------------------
// Edit
// ------------------------------------------------------------

describe('ExerciseFormSheet — edit (§6.12 O07, §9.3)', () => {
  it('prefill nama/kategori/tracking + updateExercise dipanggil + toast sukses', async () => {
    const user = userEvent.setup()
    const { onClose } = buka(CUSTOM)

    expect(namaInput().value).toBe('Cable Fly')
    expect((radioKategori('Weight training') as HTMLInputElement).checked).toBe(true)
    expect((screen.getByRole('radio', { name: /volume dihitung/ }) as HTMLInputElement).checked).toBe(
      true,
    )
    expect(screen.getByRole('button', { name: 'Simpan Perubahan' })).toBeTruthy()

    // Ubah nama lalu simpan.
    fireEvent.change(namaInput(), { target: { value: 'Cable Fly II' } })
    await user.click(screen.getByRole('button', { name: 'Simpan Perubahan' }))

    await waitFor(() => expect(h.updateExercise).toHaveBeenCalledTimes(1))
    expect(h.updateExercise).toHaveBeenCalledWith('c1', {
      name: 'Cable Fly II',
      category: 'weight_training',
      trackingType: 'weighted',
    })
    expect(screen.getByText('Perubahan exercise tersimpan.')).toBeTruthy()
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('exercise sudah dipakai → tipe tracking disabled + helper alasannya', async () => {
    h.isExerciseUsed.mockResolvedValue(true)
    buka(CUSTOM)

    // Tunggu HASIL pemeriksaan (bukan sekadar pemanggilan) — helper
    // hanya muncul setelah status "dipakai" diketahui.
    await waitFor(() =>
      expect(
        screen.getByText('Tipe tracking tidak dapat diubah karena exercise sudah dipakai.'),
      ).toBeTruthy(),
    )

    for (const radio of semuaRadioTracking()) {
      expect((radio as HTMLInputElement).disabled).toBe(true)
    }
    // Nama & kategori tetap dapat diubah (§9.3).
    expect(namaInput().disabled).toBe(false)
    expect((radioKategori('Calisthenics') as HTMLInputElement).disabled).toBe(false)
  })

  it('exercise belum dipakai → tipe tracking aktif dan bisa diubah', async () => {
    h.isExerciseUsed.mockResolvedValue(false)
    const user = userEvent.setup()
    buka(CUSTOM)

    const radioBodyweight = screen.getByRole('radio', { name: /Tanpa field beban/ })
    await waitFor(() => expect((radioBodyweight as HTMLInputElement).disabled).toBe(false))
    expect(
      screen.queryByText('Tipe tracking tidak dapat diubah karena exercise sudah dipakai.'),
    ).toBeNull()

    await user.click(radioBodyweight)
    await user.click(screen.getByRole('button', { name: 'Simpan Perubahan' }))

    await waitFor(() => expect(h.updateExercise).toHaveBeenCalledTimes(1))
    expect(h.updateExercise).toHaveBeenCalledWith(
      'c1',
      expect.objectContaining({ trackingType: 'bodyweight' }),
    )
  })
})

// ------------------------------------------------------------
// Batal / Esc / konfirmasi perubahan
// ------------------------------------------------------------

describe('ExerciseFormSheet — buang perubahan & Esc (§6.12)', () => {
  it('tanpa perubahan: Batal langsung menutup tanpa konfirmasi', async () => {
    const user = userEvent.setup()
    const { onClose } = buka()

    await user.click(screen.getByRole('button', { name: 'Batal' }))

    expect(onClose).toHaveBeenCalledTimes(1)
    expect(screen.queryByText('Buang perubahan?')).toBeNull()
  })

  it('ada perubahan: Batal → konfirmasi "Buang perubahan?"; "Tetap di sini" batal menutup', async () => {
    const user = userEvent.setup()
    const { onClose } = buka()

    await user.type(namaInput(), 'x')
    await user.click(screen.getByRole('button', { name: 'Batal' }))

    expect(screen.getByText('Buang perubahan?')).toBeTruthy()
    expect(onClose).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Tetap di sini' }))

    expect(screen.queryByText('Buang perubahan?')).toBeNull()
    expect(onClose).not.toHaveBeenCalled()
    // Form masih terbuka dengan isi yang sama.
    expect(screen.getByRole('dialog', { name: 'Tambah Exercise' })).toBeTruthy()
    expect(namaInput().value).toContain('x')
  })

  it('ada perubahan: konfirmasi "Buang perubahan" menutup form', async () => {
    const user = userEvent.setup()
    const { onClose } = buka()

    await user.type(namaInput(), 'x')
    await user.click(screen.getByRole('button', { name: 'Batal' }))
    await user.click(screen.getByRole('button', { name: 'Buang perubahan' }))

    expect(onClose).toHaveBeenCalledTimes(1)
    expect(screen.queryByText('Buang perubahan?')).toBeNull()
  })

  it('Esc tanpa perubahan → langsung menutup', async () => {
    const user = userEvent.setup()
    const { onClose } = buka()

    await user.keyboard('{Escape}')

    expect(onClose).toHaveBeenCalledTimes(1)
    expect(screen.queryByText('Buang perubahan?')).toBeNull()
  })

  it('Esc dengan perubahan → konfirmasi muncul (form tidak tertutup diam-diam)', async () => {
    const user = userEvent.setup()
    const { onClose } = buka()

    await user.type(namaInput(), 'x')
    await user.keyboard('{Escape}')

    expect(onClose).not.toHaveBeenCalled()
    expect(screen.getByText('Buang perubahan?')).toBeTruthy()
    // Esc kedua memperlakukan konfirmasi sebagai batal (kembali ke form).
    await user.keyboard('{Escape}')
    expect(onClose).not.toHaveBeenCalled()
    expect(screen.queryByText('Buang perubahan?')).toBeNull()
  })

  it('saat menyimpan, Esc tidak menutup form (permintaan tidak ditinggalkan)', async () => {
    const user = userEvent.setup()
    let selesaikan!: (v: Exercise) => void
    h.createExercise.mockReturnValue(new Promise<Exercise>((res) => (selesaikan = res)))
    const { onClose } = buka()

    await isiValid(user, 'Cable Fly')
    await user.click(screen.getByRole('button', { name: 'Simpan Exercise' }))

    await waitFor(() => expect(h.createExercise).toHaveBeenCalledTimes(1))
    await user.keyboard('{Escape}')
    expect(onClose).not.toHaveBeenCalled()

    await act(async () => {
      selesaikan(CUSTOM)
      await Promise.resolve()
    })
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1))
  })
})
