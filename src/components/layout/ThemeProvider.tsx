// ============================================================
// EVOLTRA — ThemeProvider (TECH_SPEC.md §9.7; UI_UX_SPEC.md §6.9,
// §11.4; backlog T4-01)
//
// Kontrak §9.7 yang dipegang:
// - konteks menyediakan `{ mode, resolvedTheme, setMode }`
// - mode: 'light' | 'dark' | 'system'; DEFAULT 'system';
//   fallback 'light' bila `matchMedia` tidak tersedia (jsdom, lama)
// - persistensi: `localStorage` key `workout-theme:v1`
//   (tanpa tabel/API); nilai storage TIDAK valid → dianggap 'system'
// - penerapan: `document.documentElement.dataset.theme` +
//   `style.colorScheme` + `meta[name="theme-color"]`
//   (warna `--color-bg`: light #f5f3ec / dark #141813 — keputusan
//   kecil, meta sebelumnya statis #ffffff)
// - listener `matchMedia('(prefers-color-scheme: dark)')` hanya
//   aktif saat mode 'system' (dilepas saat ganti mode manual)
// - anti-FOUC: inline script di `index.html` membaca storage &
//   menetapkan `data-theme` SEBELUM React mount/paint
//
// UI pengganti mode (ThemeToggle "Tema tampilan" di Profile) =
// task T4-02 — provider ini murni logika + DOM.
// ============================================================

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'

export type ModeTema = 'light' | 'dark' | 'system'
export type TemaTerangGelap = 'light' | 'dark'

export interface NilaiTema {
  /** Pilihan pengguna ('system' bila belum pernah memilih). */
  mode: ModeTema
  /** Mode yang benar-benar berlaku setelah resolve preferensi sistem. */
  resolvedTheme: TemaTerangGelap
  /** Terapkan mode baru + simpan ke localStorage. */
  setMode: (mode: ModeTema) => void
}

const KEY_STORAGE = 'workout-theme:v1'
const MQ_GELAP = '(prefers-color-scheme: dark)'
/** Warna `--color-bg` per tema (§2.3) untuk `meta theme-color`. */
const WARNA_META: Record<TemaTerangGelap, string> = {
  light: '#f5f3ec',
  dark: '#141813',
}

/** Baca storage; tidak valid/kosong/bermasalah → 'system' (AC). */
function bacaMode(): ModeTema {
  try {
    const nilai = localStorage.getItem(KEY_STORAGE)
    return nilai === 'light' || nilai === 'dark' || nilai === 'system' ? nilai : 'system'
  } catch {
    return 'system'
  }
}

/** Preferensi OS gelap; matchMedia hilang/throw → false = terang. */
function sistemGelap(): boolean {
  try {
    return typeof window.matchMedia === 'function' && window.matchMedia(MQ_GELAP).matches
  } catch {
    return false
  }
}

/** Mode masuk akal untuk ditulis (penjaga runtime di luar TS). */
function modeAman(mode: ModeTema): ModeTema {
  return mode === 'light' || mode === 'dark' ? mode : 'system'
}

const ThemeContext = createContext<NilaiTema | null>(null)

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState<ModeTema>(bacaMode)
  // Dibaca sekali saat mount; disinkronkan ulang oleh listener di bawah.
  const [gelapSistem, setGelapSistem] = useState<boolean>(sistemGelap)

  // Listener HANYA aktif pada mode 'system' (AC): saat mode manual,
  // perubahan preferensi OS tidak boleh mengubah tema.
  useEffect(() => {
    if (mode !== 'system' || typeof window.matchMedia !== 'function') return undefined
    let mq: MediaQueryList
    try {
      mq = window.matchMedia(MQ_GELAP)
    } catch {
      return undefined
    }
    const onUbah = (event: MediaQueryListEvent) => setGelapSistem(event.matches)
    setGelapSistem(mq.matches) // sinkron saat (re-)masuk mode system
    mq.addEventListener('change', onUbah)
    return () => mq.removeEventListener('change', onUbah)
  }, [mode])

  const resolvedTheme: TemaTerangGelap =
    mode === 'system' ? (gelapSistem ? 'dark' : 'light') : mode

  // Terapkan ke DOM (§9.7 baris "Penerapan"). Berjalan perubahan
  // resolvedTheme saja — identitas efek stabil, tanpa loop.
  useEffect(() => {
    const el = document.documentElement
    el.dataset.theme = resolvedTheme
    el.style.colorScheme = resolvedTheme
    const meta = document.querySelector('meta[name="theme-color"]')
    if (meta) meta.setAttribute('content', WARNA_META[resolvedTheme])
  }, [resolvedTheme])

  const setMode = useCallback((baru: ModeTema) => {
    const aman = modeAman(baru)
    setModeState(aman)
    try {
      localStorage.setItem(KEY_STORAGE, aman)
    } catch {
      // Storage diblokir (private mode, dsb.): tema tetap berlaku
      // selama sesi ini — jangan gagalkan render.
    }
  }, [])

  const nilai = useMemo<NilaiTema>(
    () => ({ mode, resolvedTheme, setMode }),
    [mode, resolvedTheme, setMode],
  )

  return <ThemeContext.Provider value={nilai}>{children}</ThemeContext.Provider>
}

/** Akses tema; wajib di dalam `ThemeProvider` (guard keras di test/dev). */
export function useTheme(): NilaiTema {
  const ctx = useContext(ThemeContext)
  if (!ctx) throw new Error('useTheme harus dipakai di dalam ThemeProvider')
  return ctx
}

export default ThemeProvider
