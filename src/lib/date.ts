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
 * 'YYYY-MM-DD' → "5 Des" — label sumbu X chart Progress
 * (UI_UX_SPEC.md §6.8: "Sumbu X menampilkan tanggal dalam format
 * pendek"; tanpa tahun agar muat di 360 px tanpa tumpang tindih).
 */
export function formatTanggalPendek(iso: string): string {
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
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
 * Dua tanggal ISO → label rentang singkat untuk helper periode
 * Dashboard (UI_UX_SPEC.md §9.2: "29 Nov–5 Des 2026").
 *
 * - hari yang sama: `formatDateID` ("19 Des 2026")
 * - bulan & tahun sama: "13–19 Des 2026"
 * - tahun sama: "29 Nov–5 Des 2026"
 * - tahun beda: "30 Des 2025–2 Jan 2026"
 *
 * Pemisah en-dash (–), bukan tanda hubung biasa, agar rentang tidak
 * terbaca sebagai angka negatif (§9.2 angka `tabular-nums`).
 */
export function formatRentangID(from: string, to: string): string {
  if (from === to) return formatDateID(from)

  const a = parseLocalDate(from)
  const b = parseLocalDate(to)
  const bulan = (d: Date) =>
    new Intl.DateTimeFormat('id-ID', { month: 'short' }).format(d)

  if (a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth()) {
    return `${a.getDate()}–${b.getDate()} ${bulan(b)} ${b.getFullYear()}`
  }
  if (a.getFullYear() === b.getFullYear()) {
    return `${a.getDate()} ${bulan(a)}–${b.getDate()} ${bulan(b)} ${b.getFullYear()}`
  }
  return `${a.getDate()} ${bulan(a)} ${a.getFullYear()}–${b.getDate()} ${bulan(b)} ${b.getFullYear()}`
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

/**
 * Validasi pasangan filter rentang kustom **Dari/Sampai** —
 * pencegahan revisi 25 Des 2026: "tanggal Sampai tidak boleh
 * sebelum tanggal Dari". Berlaku untuk SEMUA filter kustom
 * (panel Kustom History §6.7 & ikon filter Progress §6.8).
 *
 * Perbandingan string ISO langsung — aman kronologis (§7.4).
 * Kosong = tanpa batas → sah.
 *
 * @returns pesan error bila Dari > Sampai, `null` bila valid.
 */
export function errRentangTanggal(dari: string, sampai: string): string | null {
  return dari && sampai && dari > sampai
    ? 'Tanggal Dari tidak boleh setelah Tanggal Sampai.'
    : null
}

/** Nama default sesi mengikuti tanggal (§7.4). */
export function defaultSessionName(iso: string): string {
  return `Workout ${formatDateID(iso)}`
}
