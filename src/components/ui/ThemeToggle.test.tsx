// ============================================================
// EVOLTRA — ThemeToggle (backlog T4-02; TECH_SPEC §9.7,
// UI_UX_SPEC §2.8/§6.9)
//
// AC:
// - tiga opsi tampil & dapat dioperasikan keyboard
// - label + status aktif terbaca screen reader
// - perubahan langsung diterapkan dan disimpan (tanpa tombol simpan)
// - layout & target sentuh tidak berubah antar tema
// ============================================================

import { render, screen, fireEvent } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { ThemeProvider } from '@/components/layout/ThemeProvider'
import { ThemeToggle } from './ThemeToggle'

const KEY = 'workout-theme:v1'

function mount() {
  return render(
    <ThemeProvider>
      <ThemeToggle />
    </ThemeProvider>,
  )
}

const grup = (): HTMLElement => screen.getByRole('radiogroup', { name: 'Tema tampilan' })
const radio = (label: string): HTMLElement => screen.getByRole('radio', { name: label })
const semuaRadio = (): HTMLElement[] => screen.getAllByRole('radio')

beforeEach(() => {
  localStorage.clear()
  delete document.documentElement.dataset.theme
})

describe('ThemeToggle — bentuk & aksesibilitas §2.8/§6.9', () => {
  it('menampilkan tiga opsi: Terang, Gelap, Ikuti sistem', () => {
    mount()
    expect(semuaRadio()).toHaveLength(3)
    expect(radio('Terang')).toBeTruthy()
    expect(radio('Gelap')).toBeTruthy()
    expect(radio('Ikuti sistem')).toBeTruthy()
  })

  it('radiogroup berlabel "Tema tampilan" (teks visible + aria-labelledby)', () => {
    mount()
    const label = screen.getByText('Tema tampilan')
    expect(label).toBeTruthy()
    expect(grup().getAttribute('aria-labelledby')).toBe(label.id)
    expect(label.id).not.toBe('')
  })

  it('status aktif terbaca screen reader: aria-checked pada radio aktif', () => {
    mount() // default system
    expect(radio('Ikuti sistem').getAttribute('aria-checked')).toBe('true')
    expect(radio('Terang').getAttribute('aria-checked')).toBe('false')
    expect(radio('Gelap').getAttribute('aria-checked')).toBe('false')
    fireEvent.click(radio('Gelap'))
    expect(radio('Gelap').getAttribute('aria-checked')).toBe('true')
    expect(radio('Ikuti sistem').getAttribute('aria-checked')).toBe('false')
  })

  it('roving tabindex: hanya opsi aktif bisa dijangkau Tab', () => {
    mount()
    expect(radio('Ikuti sistem').getAttribute('tabindex')).toBe('0')
    expect(radio('Terang').getAttribute('tabindex')).toBe('-1')
    expect(radio('Gelap').getAttribute('tabindex')).toBe('-1')
    fireEvent.click(radio('Terang'))
    expect(radio('Terang').getAttribute('tabindex')).toBe('0')
    expect(radio('Ikuti sistem').getAttribute('tabindex')).toBe('-1')
  })

  it('ada deskripsi "Berlaku di perangkat ini" terhubung ke grup', () => {
    mount()
    const desk = screen.getByText('Berlaku di perangkat ini')
    expect(grup().getAttribute('aria-describedby')).toBe(desk.id)
  })
})

describe('ThemeToggle — keyboard §12.3', () => {
  it('panah kanan memilih mode berikutnya, memutar ujung, & memindah fokus', () => {
    mount()
    const sistem = radio('Ikuti sistem')
    sistem.focus()
    fireEvent.keyDown(sistem, { key: 'ArrowRight' }) // wrap: system → light
    expect(radio('Terang').getAttribute('aria-checked')).toBe('true')
    expect(document.activeElement).toBe(radio('Terang'))
    fireEvent.keyDown(radio('Terang'), { key: 'ArrowRight' })
    expect(radio('Gelap').getAttribute('aria-checked')).toBe('true')
    expect(document.activeElement).toBe(radio('Gelap'))
  })

  it('panah kiri berjalan mundur', () => {
    mount()
    const sistem = radio('Ikuti sistem')
    sistem.focus()
    fireEvent.keyDown(sistem, { key: 'ArrowLeft' })
    expect(radio('Gelap').getAttribute('aria-checked')).toBe('true')
    expect(document.activeElement).toBe(radio('Gelap'))
  })

  it('tombol biasa (Enter/Space) tidak rusak — klik memilih', () => {
    mount()
    fireEvent.click(radio('Terang'))
    expect(radio('Terang').getAttribute('aria-checked')).toBe('true')
  })
})

describe('ThemeToggle — perubahan langsung diterapkan & disimpan §6.9', () => {
  it('klik Gelap → dataset.theme dark + localStorage tersimpan', () => {
    mount()
    fireEvent.click(radio('Gelap'))
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(localStorage.getItem(KEY)).toBe('dark')
  })

  it('klik Terang → dataset.theme light + localStorage tersimpan', () => {
    mount()
    fireEvent.click(radio('Gelap'))
    fireEvent.click(radio('Terang'))
    expect(document.documentElement.dataset.theme).toBe('light')
    expect(localStorage.getItem(KEY)).toBe('light')
  })

  it('kembali Ikuti sistem → mode system tersimpan (resolve fallback terang di jsdom)', () => {
    mount()
    fireEvent.click(radio('Gelap'))
    fireEvent.click(radio('Ikuti sistem'))
    expect(localStorage.getItem(KEY)).toBe('system')
    expect(document.documentElement.dataset.theme).toBe('light') // matchMedia absen → fallback
  })

  it('pilihan bertahan: mount ulang membaca storage yang sama', () => {
    const { unmount } = mount()
    fireEvent.click(radio('Gelap'))
    unmount()
    mount()
    expect(radio('Gelap').getAttribute('aria-checked')).toBe('true')
  })
})

describe('ThemeToggle — layout & target sentuh tidak berubah antar tema §2.8', () => {
  it('semua opsi punya target sentuh min-h-touch (44 px)', () => {
    mount()
    for (const r of semuaRadio()) {
      expect(r.className).toContain('min-h-touch')
    }
  })

  it('kelas segmen aktif & non-aktif identik di tema terang & gelap (ukuran tak berubah)', () => {
    mount()
    // Ambil pasang kelas (aktif, non-aktif) — indikator aktif memang
    // berpindah antar opsi, yang dijamin: kelasnya tak bergantung tema.
    const pasang = () => {
      const aktif = semuaRadio().find((r) => r.getAttribute('aria-checked') === 'true')
      const pasif = semuaRadio().find((r) => r.getAttribute('aria-checked') === 'false')
      return { aktif: aktif?.className, pasif: pasif?.className }
    }
    const terang = pasang()
    fireEvent.click(radio('Gelap'))
    const gelap = pasang()
    fireEvent.click(radio('Terang'))
    const terang2 = pasang()
    expect(terang.aktif).toBeTruthy()
    expect(gelap.aktif).toBe(terang.aktif)
    expect(gelap.pasif).toBe(terang.pasif)
    expect(terang2).toEqual(terang)
  })

  it('tanpa warna hardcode — kelas hanya token Tailwind (bg-surface/bg-bg/text-ink)', () => {
    mount()
    for (const r of semuaRadio()) {
      expect(r.className).not.toMatch(/#[0-9a-fA-F]{3,8}|rgb\(/)
    }
  })
})
