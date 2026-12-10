// ============================================================
// EVOLTRA — AppLayout (TECH_SPEC.md §8.1, §8.2)
//
// Kerangka halaman app shell (UI_UX §5.4, §6.11 O01):
// - container `max-w-3xl mx-auto px-4` (§8.2)
// - safe-area padding atas (notch) dan bawah (home indicator)
// - padding bawah konten ≥ 96 px agar tidak tertutup BottomNav (§8.2)
// - slot untuk BottomNav/top nav diisi pada T1-17 (§8.2)
//
// Dipakai sebagai parent pathless route sehingga halaman di LUAR
// AppLayout (editor mode fokus D3/D8) tidak ikut mendapat navigasi.
// Juga bisa dipakai langsung dengan `children` (mis. NotFoundPage
// yang sudah login, UI_UX §6.10).
// ============================================================

import { type ReactNode } from 'react'
import { Outlet } from 'react-router-dom'

export interface AppLayoutProps {
  /** Bila diisi, konten ini menggantikan `<Outlet />`. */
  children?: ReactNode
}

export function AppLayout({ children }: AppLayoutProps) {
  return (
    <div data-testid="app-shell" className="flex min-h-screen flex-col bg-bg">
      <main
        id="konten-utama"
        className="mx-auto w-full max-w-3xl flex-1 px-4 pt-[calc(env(safe-area-inset-top)+1rem)] pb-[calc(env(safe-area-inset-bottom)+6rem)] md:pb-10"
      >
        {children ?? <Outlet />}
      </main>

      {/* TODO(T1-17): TopNav (≥768 px) dan BottomNav (mobile) dengan
          slot aksi tengah untuk + Workout (§8.2, UI_UX §3.2). */}
    </div>
  )
}

export default AppLayout
