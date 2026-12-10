// ============================================================
// EVOLTRA — item navigasi bersama BottomNav & TopNav
// (UI_UX_SPEC.md §3.2, §5.1–5.2; TECH_SPEC.md §8.2)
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

function IkonDaftar() {
  return (
    <Ikon>
      <path d="M9 6h11" />
      <path d="M9 12h11" />
      <path d="M9 18h11" />
      <path d="M4.5 6h.01" />
      <path d="M4.5 12h.01" />
      <path d="M4.5 18h.01" />
    </Ikon>
  )
}

function IkonBarbel() {
  return (
    <Ikon>
      <rect x="2.75" y="8.75" width="3.5" height="6.5" rx="1.25" />
      <rect x="17.75" y="8.75" width="3.5" height="6.5" rx="1.25" />
      <path d="M6.25 12h11.5" />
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
  /** Label desktop (§5.2): "Workout" tanpa tanda +. */
  label: string
  /** Label mobile (§3.2): "+ Workout"; boleh dipendekkan bila sempit (§11.4). */
  labelMobile: string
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
    labelMobile: 'Dashboard',
    to: '/',
    ikon: <IkonRumah />,
    aktif: (pathname) => pathname === '/',
  },
  {
    key: 'history',
    label: 'History',
    labelMobile: 'History',
    to: '/history',
    ikon: <IkonDaftar />,
    aktif: (pathname) => pathname.startsWith('/history'),
  },
  {
    key: 'workout',
    label: 'Workout',
    labelMobile: '+ Workout',
    to: '/workout/new',
    ikon: <IkonBarbel />,
    aktif: (pathname) => pathname.startsWith('/workout'),
  },
  {
    key: 'progress',
    label: 'Progress',
    labelMobile: 'Progress',
    to: '/progress',
    ikon: <IkonGrafikNaik />,
    aktif: (pathname) => pathname.startsWith('/progress'),
  },
  {
    key: 'profile',
    label: 'Profile',
    labelMobile: 'Profile',
    to: '/profile',
    ikon: <IkonPengguna />,
    aktif: (pathname) => pathname.startsWith('/profile'),
  },
]
