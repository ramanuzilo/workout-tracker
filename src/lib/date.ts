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

/**
 * Rentang N hari terakhir termasuk hari ini (preset filter History
 * §6.7: 7/30/90 hari) — `from = today − (N−1)`, `to = today`.
 *
 * Komponen lokal (bukan UTC) agar tidak bergeser sehari (§7.4);
 * semua operasi pada string ISO sehingga aman lintas timezone.
 *
 * @param hari jumlah hari (≥ 1)
 * @param today batas atas; default `todayISO()` — param agar mudah diuji
 * @returns `{ from, to }` string ISO `YYYY-MM-DD`
 */
export function rentangHariTerakhir(
  hari: number,
  today: string = todayISO(),
): { from: string; to: string } {
  const d = parseLocalDate(today)
  d.setDate(d.getDate() - (hari - 1))
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return { from: `${y}-${m}-${day}`, to: today }
}

/** Nama default sesi mengikuti tanggal (§7.4). */
export function defaultSessionName(iso: string): string {
  return `Workout ${formatDateID(iso)}`
}
