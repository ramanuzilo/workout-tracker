// ============================================================
// EVOLTRA — ThemeProvider (backlog T4-01; TECH_SPEC.md §9.7)
//
// AC yang dipegang:
// - default mode 'system'; fallback 'light' bila matchMedia tak ada
// - pilihan bertahan setelah reload (persist localStorage v1)
// - nilai storage tidak valid dianggap 'system'
// - listener media query hanya aktif pada mode 'system'
// - penerapan: data-theme + color-scheme + meta theme-color
// - anti-FOUC: inline script ada di index.html sebelum main.tsx
// - tanpa tabel/API (murni localStorage)
// ============================================================

import { render, screen, act } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ThemeProvider, useTheme } from './ThemeProvider'
import indexHtml from '../../../index.html?raw'

const KEY = 'workout-theme:v1'

/** Konten mini yang memperlihatkan nilai konteks + tombol ganti mode. */
function Harness() {
  const { mode, resolvedTheme, setMode } = useTheme()
  return (
    <div>
      <span data-testid="mode">{mode}</span>
      <span data-testid="resolved">{resolvedTheme}</span>
      <button type="button" onClick={() => setMode('dark')}>
        ke dark
      </button>
      <button type="button" onClick={() => setMode('light')}>
        ke light
      </button>
      <button type="button" onClick={() => setMode('system')}>
        ke system
      </button>
    </div>
  )
}

/**
 * matchMedia tiruan (pola ExerciseListPage.test.tsx): jsdom tidak
 * menyediakannya. Mengembalikan kontrol `matches` + pelacak listener.
 */
function pasangMatchMedia(awal: boolean) {
  const listener = { tambah: 0, hapus: 0 }
  let matches = awal
  const mq: Record<string, unknown> = {
    get matches() {
      return matches
    },
    media: '(prefers-color-scheme: dark)',
    addEventListener: vi.fn(() => {
      listener.tambah++
    }),
    removeEventListener: vi.fn(() => {
      listener.hapus++
    }),
  }
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: vi.fn().mockReturnValue(mq),
  })
  return {
    listener,
    /** Ubah preferensi OS + picu semua listener 'change'. */
    ubahSistem(gelap: boolean) {
      matches = gelap
      const event = { matches: gelap, media: '(prefers-color-scheme: dark)' }
      const dipanggil = (mq.addEventListener as ReturnType<typeof vi.fn>).mock.calls
      for (const [, fn] of dipanggil) (fn as (e: unknown) => void)(event)
    },
    lepas() {
      Object.defineProperty(window, 'matchMedia', {
        configurable: true,
        writable: true,
        value: undefined,
      })
    },
  }
}

const bacaThemeColor = (): string | null =>
  document.querySelector('meta[name="theme-color"]')?.getAttribute('content') ?? null

beforeEach(() => {
  localStorage.clear()
  // Bersihkan mock matchMedia test sebelumnya (jsdom aslinya tidak punya).
  delete (window as { matchMedia?: unknown }).matchMedia
  // jsdom tidak memuat index.html → meta dibuat manual (provider & anti-FOUC
  // sama-sama mengharapkannya ada; di browser selalu ada).
  const meta = document.createElement('meta')
  meta.setAttribute('name', 'theme-color')
  meta.setAttribute('content', '#ffffff')
  document.head.appendChild(meta)
  delete document.documentElement.dataset.theme
  document.documentElement.removeAttribute('style')
  vi.restoreAllMocks()
})

describe('ThemeProvider — mode & persistensi §9.7', () => {
  it('default mengikuti sistem; matchMedia hilang → fallback terang (light)', () => {
    render(
      <ThemeProvider>
        <Harness />
      </ThemeProvider>,
    )
    expect(screen.getByTestId('mode').textContent).toBe('system')
    expect(screen.getByTestId('resolved').textContent).toBe('light')
    expect(document.documentElement.dataset.theme).toBe('light')
  })

  it('saat sistem gelap (matchMedia ada) → resolved dark tanpa pilihan manual', () => {
    pasangMatchMedia(true)
    render(
      <ThemeProvider>
        <Harness />
      </ThemeProvider>,
    )
    expect(screen.getByTestId('mode').textContent).toBe('system')
    expect(screen.getByTestId('resolved').textContent).toBe('dark')
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(bacaThemeColor()).toBe('#141813')
  })

  it('setMode menyimpan ke localStorage v1 + menerapkan DOM & meta', () => {
    pasangMatchMedia(false)
    render(
      <ThemeProvider>
        <Harness />
      </ThemeProvider>,
    )
    act(() => {
      screen.getByRole('button', { name: 'ke dark' }).click()
    })
    expect(localStorage.getItem(KEY)).toBe('dark')
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(document.documentElement.style.colorScheme).toBe('dark')
    expect(bacaThemeColor()).toBe('#141813')
    act(() => {
      screen.getByRole('button', { name: 'ke light' }).click()
    })
    expect(localStorage.getItem(KEY)).toBe('light')
    expect(document.documentElement.dataset.theme).toBe('light')
    expect(bacaThemeColor()).toBe('#f5f3ec')
  })

  it('pilihan bertahan setelah reload (remount membaca storage) + data-theme ikut', () => {
    localStorage.setItem(KEY, 'dark')
    const { unmount } = render(
      <ThemeProvider>
        <Harness />
      </ThemeProvider>,
    )
    expect(screen.getByTestId('resolved').textContent).toBe('dark')
    expect(document.documentElement.dataset.theme).toBe('dark')
    unmount()
    // "reload": mount ulang dari storage yang sama
    render(
      <ThemeProvider>
        <Harness />
      </ThemeProvider>,
    )
    expect(screen.getByTestId('mode').textContent).toBe('dark')
    expect(screen.getByTestId('resolved').textContent).toBe('dark')
    // AC T4-09: persistensi terbukti pada atribut DOM `data-theme`.
    expect(document.documentElement.dataset.theme).toBe('dark')
  })

  it('nilai storage tidak valid dianggap system', () => {
    for (const rusak of ['merah', 'DARK', '1', '{"x":1}', '']) {
      localStorage.setItem(KEY, rusak)
      const { unmount } = render(
        <ThemeProvider>
          <Harness />
        </ThemeProvider>,
      )
      expect(screen.getByTestId('mode').textContent).toBe('system')
      unmount()
      localStorage.clear()
    }
  })
})

describe('ThemeProvider — listener media query hanya saat mode system (AC)', () => {
  it('mode system: dengar change event preferensi OS', () => {
    const mm = pasangMatchMedia(false)
    render(
      <ThemeProvider>
        <Harness />
      </ThemeProvider>,
    )
    expect(mm.listener.tambah).toBe(1)
    act(() => {
      mm.ubahSistem(true)
    })
    expect(screen.getByTestId('resolved').textContent).toBe('dark')
    expect(document.documentElement.dataset.theme).toBe('dark')
    act(() => {
      mm.ubahSistem(false)
    })
    expect(screen.getByTestId('resolved').textContent).toBe('light')
  })

  it('mode manual: listener DILEPAS — perubahan OS tak mengubah tema', () => {
    const mm = pasangMatchMedia(false)
    render(
      <ThemeProvider>
        <Harness />
      </ThemeProvider>,
    )
    act(() => {
      screen.getByRole('button', { name: 'ke light' }).click()
    })
    expect(mm.listener.hapus).toBe(1)
    act(() => {
      mm.ubahSistem(true) // OS jadi gelap, tapi mode manual light
    })
    expect(screen.getByTestId('resolved').textContent).toBe('light')
    expect(document.documentElement.dataset.theme).toBe('light')
  })

  it('kembali ke system → listener dipasang ulang & OS terbaca', () => {
    const mm = pasangMatchMedia(true)
    render(
      <ThemeProvider>
        <Harness />
      </ThemeProvider>,
    )
    act(() => {
      screen.getByRole('button', { name: 'ke light' }).click()
    })
    expect(mm.listener.hapus).toBe(1)
    act(() => {
      screen.getByRole('button', { name: 'ke system' }).click()
    })
    expect(mm.listener.tambah).toBe(2) // pasang awal + pasang ulang
    expect(screen.getByTestId('resolved').textContent).toBe('dark')
  })

  it('matchMedia tidak ada → tidak ada listener, tema tetap jalan', () => {
    render(
      <ThemeProvider>
        <Harness />
      </ThemeProvider>,
    )
    expect(screen.getByTestId('resolved').textContent).toBe('light')
    act(() => {
      screen.getByRole('button', { name: 'ke dark' }).click()
    })
    expect(document.documentElement.dataset.theme).toBe('dark')
  })
})

describe('ThemeProvider — guard & kontrak', () => {
  it('useTheme di luar provider melempar error jelas', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    function TanpaProvider() {
      useTheme()
      return null
    }
    expect(() => render(<TanpaProvider />)).toThrow('useTheme harus dipakai di dalam ThemeProvider')
    spy.mockRestore()
  })
})

describe('anti-FOUC — inline script di index.html (AC: tanpa flash)', () => {
  it('membaca key workout-theme:v1 & menyetel data-theme', () => {
    expect(indexHtml).toContain("localStorage.getItem('workout-theme:v1')")
    expect(indexHtml).toContain("el.setAttribute('data-theme', tema)")
  })

  it('script berjalan SEBELUM modul React (src/main.tsx)', () => {
    const iScript = indexHtml.indexOf('workout-theme:v1')
    const iMain = indexHtml.indexOf('src="/src/main.tsx"')
    expect(iScript).toBeGreaterThan(-1)
    expect(iMain).toBeGreaterThan(iScript)
  })

  it('meta theme-color default = warna terang #f5f3ec (bukan #ffffff)', () => {
    expect(indexHtml).toContain('content="#f5f3ec"')
    expect(indexHtml).not.toContain('content="#ffffff"')
  })

  it('fallback sistem (matchMedia) & catch aman ke terang', () => {
    expect(indexHtml).toContain("(prefers-color-scheme: dark)")
    expect(indexHtml).toContain('mode !== \'light\' && mode !== \'dark\'')
    // error apa pun → :root terang (default CSS), tanpa uncaught
    expect(indexHtml).toMatch(/catch\s*\([^)]*\)\s*\{[^}]*\}/)
  })
})
