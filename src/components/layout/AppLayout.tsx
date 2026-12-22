// ============================================================
// EVOLTRA — AppLayout (TECH_SPEC.md §8.1, §8.2)
//
// Kerangka halaman app shell (UI_UX §5.1–5.4):
// - container `max-w-5xl mx-auto px-4` (§8.2 — hybrid: shell
//   fullscreen, konten maksimal 1024 px; keputusan user, revisi
//   menggantikan max-w-3xl)
// - safe-area padding atas (notch) dan bawah (home indicator)
// - padding bawah konten ≥ 96 px agar tidak tertutup BottomNav (§8.2)
// - TopNav (≥768 px) dan BottomNav (< 768 px) — keduanya hanya ada
//   di app shell: editor mode fokus dan halaman Auth tidak memakai
//   layout ini (§3.3, §8.2)
//
// Dipakai sebagai parent pathless route sehingga halaman di LUAR
// AppLayout (editor mode fokus D3/D8) tidak ikut mendapat navigasi.
// Juga bisa dipakai langsung dengan `children` (mis. NotFoundPage
// yang sudah login, UI_UX §6.10).
// ============================================================

import { type ReactNode } from 'react'
import { Outlet } from 'react-router-dom'
import { TopNav } from '@/components/layout/TopNav'
import { BottomNav } from '@/components/layout/BottomNav'

export interface AppLayoutProps {
  /** Bila diisi, konten ini menggantikan `<Outlet />`. */
  children?: ReactNode
}

export function AppLayout({ children }: AppLayoutProps) {
  return (
    <div data-testid="app-shell" className="flex min-h-screen flex-col bg-bg">
      <TopNav />

      <main
        id="konten-utama"
        // [overflow-wrap:anywhere] (via arbitrary property — Tailwind
        // 3.4.19 tak punya wrap-anywhere): nama panjang tanpa spasi
        // tidak overflow & min-content ikut mengecil (T4-05, AC:
        // nama panjang wrap tanpa horizontal scroll; break-word saja
        // tidak cukup untuk item flex dengan min-width:auto).
        className="mx-auto w-full max-w-5xl flex-1 px-4 pt-[calc(env(safe-area-inset-top)+1rem)] pb-[calc(env(safe-area-inset-bottom)+6rem)] [overflow-wrap:anywhere] md:pb-10"
      >
        {children ?? <Outlet />}
      </main>

      <BottomNav />
    </div>
  )
}

export default AppLayout
