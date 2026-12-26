// ============================================================
// EVOLTRA — metrik Progress (UI_UX_SPEC.md §6.8 tabel metrik,
// §9.3 aturan data, TECH_SPEC.md §7.1, backlog T3-07)
//
// Satu sumber untuk judul, satuan, dan nilai tiap metrik sehingga
// kartu chart, ringkasan, tooltip, dan tabel tidak pernah berbeda:
//
// | Metrik  | Nilai per tanggal        | Sumbu Y | Ringkasan   |
// |---------|--------------------------|---------|-------------|
// | Weight  | top set (beban tertinggi)| kg      | Terakhir/Terbaik |
// | Reps    | total reps seluruh set   | reps    | Terakhir/Terbaik |
//
// Aturan yang dipegang:
// - `weight` memakai `ProgressPoint.topWeight` — `null` bila sesi
//   tanpa external load → TIDAK diplot (gap §7.1), bukan `0`.
// - `reps` memakai `totalReps` — selalu ada dan selalu dijumlah.
// - "Terakhir" = titik terbaru (daftar terurut tanggal naik §7.2);
//   "Terbaik" = maksimum dari seluruh nilai yang ditampilkan —
//   rata-rata/moving average tidak ada di MVP (§9.5).
// - Angka format id-ID (`formatNumberID` §7.6); `null` → `—`,
//   bukan `0` (D19).
// ============================================================

import { formatNumberID } from '@/lib/calculations'
import type { ProgressPoint } from '@/types/domain'

/** Metrik chart (§6.8 — default Weight, §9.3). */
export type Metrik = 'weight' | 'reps'

/** Urutan segmented metrik (§6.8 wireframe: Weight lalu Reps). */
export const METRIK: readonly Metrik[] = ['weight', 'reps'] as const

/** Label tombol segmented. */
export const LABEL_METRIK: Record<Metrik, string> = {
  weight: 'Weight',
  reps: 'Reps',
}

/** Judul kartu — menyebut metrik + agregasi (§9.3). */
export const JUDUL_METRIK: Record<Metrik, string> = {
  weight: 'Beban tertinggi per sesi',
  reps: 'Total reps per sesi',
}

/** Satuan kanan-atas kartu, tooltip, dan ringkasan (§9.3). */
export const SATUAN: Record<Metrik, string> = {
  weight: 'kg',
  reps: 'reps',
}

/**
 * Label sumbu Y Recharts (revisi poin 5) — satuan pindah dari
 * tiap tick ke SATUAN di label sumbu, sehingga angka tick polos
 * ("60", bukan "60 kg") — konsisten chart Volume Dashboard.
 */
export const LABEL_SUMBU: Record<Metrik, string> = {
  weight: '(beban (kg))',
  reps: '(reps)',
}

/** Nilai satu titik untuk metrik aktif — `null` = gap (§7.1). */
export function nilaiTitik(point: ProgressPoint, metrik: Metrik): number | null {
  return metrik === 'weight' ? point.topWeight : point.totalReps
}

/** "62,5 kg" / "28 reps"; `null` → `—` (bukan `0`, D19/§7.6). */
export function formatDenganSatuan(nilai: number | null, metrik: Metrik): string {
  if (nilai === null) return '—'
  return `${formatNumberID(nilai)} ${SATUAN[metrik]}`
}

/**
 * Sel tabel (§6.8 contoh): weight diberi satuan `kg`, reps angka
 * polos; `null` → `—`.
 */
export function formatSelTabel(nilai: number | null, metrik: Metrik): string {
  if (nilai === null) return '—'
  return metrik === 'weight'
    ? `${formatNumberID(nilai)} ${SATUAN.weight}`
    : formatNumberID(nilai)
}

/** Nilai metrik pada titik TERBARU (daftar terurut naik §7.2). */
export function terakhir(points: ProgressPoint[], metrik: Metrik): number | null {
  const terbaru = points[points.length - 1]
  return terbaru ? nilaiTitik(terbaru, metrik) : null
}

/** Nilai tertinggi dari seluruh titik — `null` bila tak ada nilai. */
export function terbaik(points: ProgressPoint[], metrik: Metrik): number | null {
  let maks: number | null = null
  for (const p of points) {
    const v = nilaiTitik(p, metrik)
    if (v !== null && (maks === null || v > maks)) maks = v
  }
  return maks
}

/**
 * Semua titik tanpa nilai untuk metrik ini → chart akan kosong.
 * Dipakai untuk mengganti chart dengan catatan (UI_UX §9.7:
 * "Jangan menampilkan chart dengan sumbu kosong").
 */
export function semuaNull(points: ProgressPoint[], metrik: Metrik): boolean {
  return points.length > 0 && points.every((p) => nilaiTitik(p, metrik) === null)
}

/**
 * Batas jumlah label sumbu X (UI_UX §6.8: "data > 12 titik →
 * subset label setiap n"; "label tidak boleh bertumpuk").
 *
 * 12 label `5 Des` tidak muat di 360 px (± 276 px tersedia setelah
 * kartu & sumbu Y), jadi batas aman dipakai 6 — aturan subset-nya
 * tetap berlaku untuk semua jumlah titik.
 */
export const MAKS_LABEL_X = 6

/**
 * `interval` Recharts untuk sumbu X (0 = tampilkan semua tick,
 * n = tampilkan tiap tick ke-(n+1)) agar label tersubset dan tidak
 * bertumpuk.
 */
export function intervalLabelX(jumlahTitik: number): number {
  if (jumlahTitik <= MAKS_LABEL_X) return 0
  return Math.ceil(jumlahTitik / MAKS_LABEL_X) - 1
}
