// ============================================================
// EVOLTRA — utilitas tanggal (TECH_SPEC.md §7.4, backlog T2-09)
//
// Aturan §7.4:
// - `workout_date` dikirim sebagai string `YYYY-MM-DD`, TIDAK
//   PERNAH `toISOString()` (yang bisa bergeser sehari tergantung
//   timezone lokal).
// - Semua operasi memakai komponen LOkal (`getFullYear`,
//   `getMonth`, `getDate`) — bukan komponen UTC.
// - Filter tanggal memakai string ISO langsung.
//
// Semua fungsi murni terhadap `Date`/string → mudah diuji
// (pergantian bulan/tahun, timezone) §12.1.
// ============================================================

/** 'YYYY-MM-DD' → Date lokal (tanpa pergeseran UTC) */
export function parseLocalDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d)
}

/** Tanggal hari ini versi lokal: 'YYYY-MM-DD' (bukan UTC). */
export function todayISO(): string {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/** 'YYYY-MM-DD' → "5 Des 2026" (format `id-ID`, UI_UX §11). */
export function formatDateID(iso: string): string {
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(parseLocalDate(iso))
}

/**
 * 'YYYY-MM-DD' → "Desember 2026" (label kelompok bulan History,
 * UI_UX_SPEC.md D11 / §6.7 — casing mengikuti CSS di call site).
 */
export function formatMonthID(iso: string): string {
  return new Intl.DateTimeFormat('id-ID', {
    month: 'long',
    year: 'numeric',
  }).format(parseLocalDate(iso))
}

/** Nama default sesi mengikuti tanggal (§7.4). */
export function defaultSessionName(iso: string): string {
  return `Workout ${formatDateID(iso)}`
}
