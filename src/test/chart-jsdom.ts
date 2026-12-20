// ============================================================
// EVOLTRA — shim ukuran chart di jsdom (TECH_SPEC.md §12.3,
// backlog T3-07)
//
// `ResponsiveContainer` Recharts mengukur elemen lewat
// `clientWidth`/`clientHeight` + `ResizeObserver`. jsdom tidak
// mempunyai layout: semua ukuran 0 dan `ResizeObserver` tidak ada,
// sehingga container tidak pernah merender SVG (`width <= 0` →
// null) dan tes chart selalu gagal.
//
// Shim ini memberi ukuran tetap (default 640×280) + stub observer
// agar `.recharts-surface` muncul. Dipakai ProgressChart.test dan
// ProgressPage.test; SELALU pulihkan dengan `bongkarUkuranChart()`
// agar test lain tidak mewarisi ukuran palsu.
// ============================================================

import { vi } from 'vitest'

const PROTO = HTMLElement.prototype as unknown as Record<string, unknown>
const KUNCI = ['offsetWidth', 'clientWidth', 'offsetHeight', 'clientHeight'] as const

/** Deskriptor asli jsdom — disimpan sekali agar bisa dipulihkan persis. */
const ASLI = new Map<string, PropertyDescriptor | undefined>()

function simpanAsli(kunci: string): void {
  if (!ASLI.has(kunci)) {
    ASLI.set(kunci, Object.getOwnPropertyDescriptor(PROTO, kunci))
  }
}

/** Pasang ukuran tetap + stub ResizeObserver (panggil di beforeEach). */
export function pasangUkuranChart(lebar = 640, tinggi = 280): void {
  const ukuran: Record<string, number> = {
    offsetWidth: lebar,
    clientWidth: lebar,
    offsetHeight: tinggi,
    clientHeight: tinggi,
  }
  for (const k of KUNCI) {
    simpanAsli(k)
    Object.defineProperty(PROTO, k, { configurable: true, get: () => ukuran[k] })
  }
  vi.stubGlobal(
    'ResizeObserver',
    class ResizeObserverStub {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
}

/** Hapus shim (panggil di afterEach) — deskriptor jsdom dipulihkan. */
export function bongkarUkuranChart(): void {
  vi.unstubAllGlobals()
  for (const k of KUNCI) {
    const asli = ASLI.get(k)
    if (asli) Object.defineProperty(PROTO, k, asli)
    else delete PROTO[k]
    ASLI.delete(k)
  }
}
