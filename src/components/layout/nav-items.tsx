// ============================================================
// EVOLTRA — item navigasi bersama BottomNav & TopNav
// (UI_UX_SPEC.md §3.2, §5.1–5.2; TECH_SPEC.md §8.2)
//
// Catatan revisi (21 Des 2026, keputusan user): top nav DESKTOP
// menyembunyikan item "workout" (filter di TopNav.tsx) karena tujuannya
// sama dengan tombol "Mulai Workout"; BottomNav mobile tetap 5 item.
// Item di file ini tidak dihapus — tetap dipakai BottomNav.
//
// Aturan §3.2 yang dipegang:
// - urutan sama di mobile & desktop: Dashboard, History, Workout,
//   Progress, Profile
// - item Workout selalu menuju /workout/new; aktif bila path
//   DI AWALI /workout (bukan hanya persis tujuan)
// - Dashboard aktif hanya pada path persis /
// - ikon = SVG inline bergaya garis (stroke 1.75, §2.6) — tanpa
//   dependency ikon baru (§2.6/Q4)
// ============================================================

import type { ReactNode } from 'react'

/** SVG garis 24 px; ikon dekoratif → aria-hidden (§12.5). */
function Ikon({ children }: { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-full w-full"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  )
}

function IkonRumah() {
  return (
    <Ikon>
      <path d="M3 11.2 12 4l9 7.2" />
      <path d="M5.75 10v9.25h12.5V10" />
      <path d="M9.75 19.25V14h4.5v5.25" />
    </Ikon>
  )
}

/** Ikon jam (lingkaran + jarum) — History (revisi T4-12 #1:
 *  ikon "daftar" dianggap membingungkan peserta test; jam =  *  konvensi umum untuk riwayat). */
function IkonJam() {
  return (
    <Ikon>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7.25V12l3.5 2" />
    </Ikon>
  )
}

/** Ikon aksi tengah: plus garis (bukan barbel) — keputusan revisi T1-17. */
function IkonPlus() {
  return (
    <Ikon>
      <path d="M12 5.5v13" />
      <path d="M5.5 12h13" />
    </Ikon>
  )
}

function IkonGrafikNaik() {
  return (
    <Ikon>
      <path d="M4 20h16" />
      <path d="m5.5 16 4.5-4.5 3.5 3.5L20 7.5" />
    </Ikon>
  )
}

function IkonPengguna() {
  return (
    <Ikon>
      <circle cx="12" cy="8" r="3.5" />
      <path d="M5 19.5c1.6-3.2 4-4.8 7-4.8s5.4 1.6 7 4.8" />
    </Ikon>
  )
}

export interface NavItem {
  /** Kunci stabil untuk React. */
  key: string
  /** Label tampil — sama di mobile & desktop (revisi T1-17). */
  label: string
  /** Tujuan klik; item Workout selalu membuka editor baru (§3.2). */
  to: string
  ikon: ReactNode
  /** Aturan active state §3.2 — memakai path, bukan sekadar tujuan. */
  aktif: (pathname: string) => boolean
}

export const NAV_ITEMS: NavItem[] = [
  {
    key: 'dashboard',
    label: 'Dashboard',
    to: '/',
    ikon: <IkonRumah />,
    aktif: (pathname) => pathname === '/',
  },
  {
    key: 'history',
    label: 'History',
    to: '/history',
    ikon: <IkonJam />,
    aktif: (pathname) => pathname.startsWith('/history'),
  },
  {
    key: 'workout',
    // Revisi T1-17: ikon plus + label "Workout" (bukan barbel "+ Workout").
    label: 'Workout',
    to: '/workout/new',
    ikon: <IkonPlus />,
    aktif: (pathname) => pathname.startsWith('/workout'),
  },
  {
    key: 'progress',
    label: 'Progress',
    to: '/progress',
    ikon: <IkonGrafikNaik />,
    aktif: (pathname) => pathname.startsWith('/progress'),
  },
  {
    key: 'profile',
    label: 'Profile',
    to: '/profile',
    ikon: <IkonPengguna />,
    aktif: (pathname) => pathname.startsWith('/profile'),
  },
]
