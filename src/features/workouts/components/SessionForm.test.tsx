// ============================================================
// EVOLTRA — uji SessionForm (UI_UX_SPEC.md §6.3 "Info sesi" +
// "Validasi & error", TECH_SPEC.md §9.3, §8.8, backlog T2-11)
//
// Mencakup acceptance: nama & tanggal wajib / catatan opsional,
// nama default ditampilkan terkendali, tanggal tak valid ditolak,
// error tidak menghapus input, label terhubung ke input — plus
// timing §7.3 (blur = format, submit = kelengkapan), fokus ke
// field pertama yang salah (§8.8), dan disclosure catatan.
//
// Catatan jsdom: `input[type=date]` men-sanitize nilai tak valid
// (mis. "2026-02-31") menjadi "" — penolakan tanggal mustahil
// diuji di validation.test.ts (T2-08, `validateWorkoutDate`);
// di sini jalur inline-nya diuji lewat tanggal kosong (validator
// & pesan yang sama: "Tanggal tidak valid.").
// ============================================================

import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { SessionForm, type SessionFormPatch, type SessionFormProps } from './SessionForm'

const TANGGAL = '2026-12-05'

function renderForm(awal?: Partial<SessionFormProps>) {
  const onChange = vi.fn()
  const onValidSubmit = vi.fn()
  render(
    <SessionForm
      name=""
      workoutDate={TANGGAL}
      notes=""
      onChange={onChange}
      onValidSubmit={onValidSubmit}
      {...awal}
    />,
  )
  return { onChange, onValidSubmit }
}

const namaInput = () => screen.getByLabelText('Nama workout') as HTMLInputElement
const tanggalInput = () => screen.getByLabelText('Tanggal') as HTMLInputElement
const form = () => screen.getByLabelText('Nama workout').closest('form')!
const submit = () => fireEvent.submit(form())
const alerts = () => screen.queryAllByRole('alert').map((el) => el.textContent ?? '')

/**
 * Harness TERKENDALI — state di dalam test meniru reducer editor,
 * supaya ketikan menumpuk (props tetap, onChange di-mock → nilai
 * dikembalikan kosong tiap ketikan dan test jadi tidak valid).
 */
function renderKontrol(awal?: Partial<SessionFormProps>) {
  const panggilan: SessionFormPatch[] = []
  const onValidSubmit = vi.fn()

  function Harness() {
    const [state, setState] = useState({
      name: awal?.name ?? '',
      workoutDate: awal?.workoutDate ?? TANGGAL,
      notes: awal?.notes ?? '',
    })
    return (
      <SessionForm
        name={state.name}
        workoutDate={state.workoutDate}
        notes={state.notes}
        onChange={(patch) => {
          panggilan.push(patch)
          setState((prev) => ({ ...prev, ...patch }))
        }}
        onValidSubmit={onValidSubmit}
      />
    )
  }

  render(<Harness />)
  return { panggilan, onValidSubmit }
}

describe('SessionForm — struktur & label (acceptance T2-11)', () => {
  it('label terhubung ke input (htmlFor ↔ id) untuk nama & tanggal', () => {
    renderForm()

    const labelNama = screen.getByText('Nama workout')
    const labelTanggal = screen.getByText('Tanggal')
    expect(labelNama.getAttribute('for')).toBe(namaInput().id)
    expect(labelTanggal.getAttribute('for')).toBe(tanggalInput().id)
    expect(tanggalInput().type).toBe('date')
  })

  it('nama memakai maxLength=100 (§6.3/§9.3)', () => {
    renderForm()
    expect(namaInput().getAttribute('maxlength')).toBe('100')
  })

  it('helper klarifikasi workout vs exercise tampil & terhubung ke input (revisi T4-12 #4)', () => {
    renderForm()
    const helper = screen.getByText(/Satu workout = satu sesi latihan/)
    // Terhubung via aria-describedby (§7.3) — terbaca screen reader.
    expect(namaInput().getAttribute('aria-describedby')).toContain(helper.id)
  })

  it('nilai terkendali dari props + perubahan mengirim patch yang sesuai', async () => {
    const user = userEvent.setup()
    const { panggilan } = renderKontrol({ name: 'Workout 14 Des 2026' })

    expect(namaInput().value).toBe('Workout 14 Des 2026')

    await user.clear(namaInput())
    await user.type(namaInput(), 'Leg Day')

    expect(namaInput().value).toBe('Leg Day')
    const terakhir = panggilan.at(-1)
    expect(terakhir).toEqual({ name: 'Leg Day' })
    expect(Object.keys(terakhir ?? {})).toEqual(['name'])
  })
})

describe('SessionForm — submit (§8.8: error inline + fokus pertama salah)', () => {
  it('submit kosong → error nama & tanggal, fokus ke NAMA, input tidak dihapus', () => {
    const { onValidSubmit } = renderForm({ name: '', workoutDate: '' })

    submit()

    expect(alerts().join(' ')).toContain('Nama sesi wajib diisi.')
    expect(alerts().join(' ')).toContain('Tanggal tidak valid.')
    expect(document.activeElement).toBe(namaInput())
    expect(namaInput().getAttribute('aria-invalid')).toBe('true')
    expect(namaInput().value).toBe('') // state utuh, bukan reset
    expect(onValidSubmit).not.toHaveBeenCalled()
  })

  it('nama terisi, tanggal kosong → hanya error tanggal, fokus ke tanggal, nama tetap utuh', () => {
    const { onValidSubmit } = renderForm({ name: 'Leg Day', workoutDate: '' })

    submit()

    expect(alerts()).toHaveLength(1)
    expect(alerts()[0]).toContain('Tanggal tidak valid.')
    expect(document.activeElement).toBe(tanggalInput())
    // "Error tidak menghapus input" — nama yang benar tidak hilang.
    expect(namaInput().value).toBe('Leg Day')
    expect(onValidSubmit).not.toHaveBeenCalled()
  })

  it('nama berisi spasi saja → tetap dianggap kosong (trim)', () => {
    renderForm({ name: '   ', workoutDate: '' })

    submit()

    expect(alerts().join(' ')).toContain('Nama sesi wajib diisi.')
    expect(namaInput().value).toBe('   ') // input tidak dibersihkan paksa
    expect(document.activeElement).toBe(namaInput())
  })

  it('semua valid → onValidSubmit dipanggil, tanpa error', () => {
    const { onValidSubmit } = renderForm({ name: 'Leg Day', workoutDate: TANGGAL })

    submit()

    expect(onValidSubmit).toHaveBeenCalledTimes(1)
    expect(alerts()).toHaveLength(0)
  })

  it('error hilang saat pengguna memperbaiki (§7.3)', async () => {
    const user = userEvent.setup()
    renderForm({ name: '', workoutDate: TANGGAL })

    submit()
    expect(alerts()).toHaveLength(1)

    await user.type(namaInput(), 'Leg Day')
    expect(alerts()).toHaveLength(0)
    expect(namaInput().getAttribute('aria-invalid')).toBeNull()
  })
})

describe('SessionForm — timing blur vs submit (§7.3)', () => {
  it('blur pada field kosong TIDAK menampilkan error (kelengkapan = submit)', async () => {
    const user = userEvent.setup()
    renderForm({ name: '', workoutDate: TANGGAL })

    await user.click(namaInput())
    await user.tab() // blur dengan nilai kosong

    expect(alerts()).toHaveLength(0)
  })

  it('blur pada nilai non-kosong yang salah menampilkan error (format saat blur)', async () => {
    const user = userEvent.setup()
    renderKontrol({ name: '', workoutDate: TANGGAL })

    // Spasi: non-kosong mentah, tapi trim → kosong → tidak valid.
    await user.type(namaInput(), '   ')
    await user.tab()

    expect(alerts().join(' ')).toContain('Nama sesi wajib diisi.')
    expect(document.activeElement).not.toBe(namaInput())
  })
})

describe('SessionForm — catatan opsional (§6.3 disclosure)', () => {
  it('tersembunyi awal; klik toggle membuka textarea 3 baris + aria-expanded', async () => {
    const user = userEvent.setup()
    renderForm()

    const toggle = screen.getByRole('button', { name: 'Tambah catatan (opsional)' })
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    expect(screen.queryByRole('textbox', { name: /catatan/i })).toBeNull()

    await user.click(toggle)

    expect(toggle.getAttribute('aria-expanded')).toBe('true')
    const textarea = screen.getByRole('textbox', { name: /catatan/i }) as HTMLTextAreaElement
    expect(textarea.rows).toBe(3)
    expect(document.getElementById('session-form-catatan')?.contains(textarea)).toBe(true)
  })

  it('mengetik catatan mengirim patch { notes } — catatan tetap opsional', async () => {
    const user = userEvent.setup()
    const { panggilan, onValidSubmit } = renderKontrol({ name: 'Leg Day' })

    await user.click(screen.getByRole('button', { name: 'Tambah catatan (opsional)' }))
    await user.type(screen.getByRole('textbox', { name: /catatan/i }), 'Panas')

    expect(panggilan.at(-1)).toEqual({ notes: 'Panas' })

    // Catatan bukan bagian validasi submit.
    submit()
    expect(onValidSubmit).toHaveBeenCalledTimes(1)
  })

  it('catatan sudah terisi (draft dipulihkan) → textarea terbuka otomatis, tombol bisa menutup', async () => {
    const user = userEvent.setup()
    renderForm({ notes: 'PR squat 100 kg' })

    const toggle = screen.getByRole('button', { name: 'Tambah catatan (opsional)' })
    expect(toggle.getAttribute('aria-expanded')).toBe('true')
    expect((screen.getByRole('textbox', { name: /catatan/i }) as HTMLTextAreaElement).value).toBe(
      'PR squat 100 kg',
    )

    await user.click(toggle)
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    expect(screen.queryByRole('textbox', { name: /catatan/i })).toBeNull()
  })
})
