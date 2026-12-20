// ============================================================
// EVOLTRA — SummaryCard (UI_UX_SPEC.md §6.2 aturan kartu ringkasan,
// §9.2 "Kartu ringkasan", TECH_SPEC.md §3.1, backlog T3-05)
//
// Anatomi §6.2: label DI ATAS angka, helper DI BAWAH angka;
// angka `text-3xl` untuk volume (hero) dan `text-2xl` untuk dua
// kartu kecil; label casing mengikuti wireframe (caller menentukan).
//
// Yang dipegang:
// - Kartu TIDAK interaktif (acceptance T3-05: hanya tautan
//   **Lihat semua** yang dapat diklik) — murni tampilan, tanpa
//   onClick/tabIndex/role.
// - `tabular-nums` + `break-words` (TECH_SPEC §9.2 anti-overflow
//   360 px — angka panjang tidak memaksa layout).
// - Nilai `N/A` (bukan `0 kg`) & helper khusus ditentukan caller
//   (§7.1 — null ≠ 0); komponen hanya menampilkan apa adanya.
// ============================================================

export interface SummaryCardProps {
  /** Label di atas angka ("TOTAL VOLUME", "Workout", "Set"). */
  label: string
  /** Angka yang sudah diformat caller (`3.240 kg` / `N/A` / `0`). */
  value: string
  /** Helper kecil di bawah angka (opsional). */
  helper?: string
  /** Hero = kartu volume (angka terbesar, lebar penuh di mobile). */
  hero?: boolean
  /** Kelas tambahan dari caller (grid placement §9.2). */
  className?: string
}

export function SummaryCard({
  label,
  value,
  helper,
  hero = false,
  className,
}: SummaryCardProps) {
  return (
    <div
      className={[
        'rounded-card border border-line bg-surface px-4 py-3',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <p className="text-xs font-semibold tracking-wide text-ink-muted">
        {label}
      </p>
      <p
        className={[
          'mt-1 break-words font-bold tabular-nums text-ink',
          hero ? 'text-3xl' : 'text-2xl',
        ].join(' ')}
      >
        {value}
      </p>
      {helper && <p className="mt-1 text-sm text-ink-muted">{helper}</p>}
    </div>
  )
}

export default SummaryCard
