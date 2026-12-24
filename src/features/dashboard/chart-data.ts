// ============================================================
// EVOLTRA — data grafik Dashboard (revisi user 24 Des 2026:
// "sebelum Workout terakhir berikan grafik" — 2 grafik: aktivitas
// + volume per workout)
//
// Fungsi murni (tanpa I/O) agar mudah diuji §12.1:
// - `titikActivity` — jumlah workout PER HARI pada rentang; hari
//   tanpa workout tetap muncul (count 0) sehingga celah terbaca.
//   Periode `'all'` tanpa rentang → rentang dihitung dari sesi
//   pertama sampai hari ini. Rentang panjang (> 180 hari) di-agregasi
//   per MINGGU agar sumbu X tetap terbaca (bukan ratusan tick).
// - `titikVolume` — SATU titik per workout (urut naik §7.2), dengan
//   volume terpecah per kategori: `wt` (weight training) & `cal`
//   (calisthenics). `tanpaBeban` = sesi TANPA external load —
//   ditampilkan sebagai penanda khusus, BUKAN 0 kg (§7.1, revisi
//   user: kalistenik murni tidak memalsukan angka).
// ============================================================

import { parseLocalDate, todayISO } from '@/lib/date'
import type { SessionSummary } from '@/types/domain'

/** Batas harian: di atas ini grafik aktivitas jadi mingguan. */
export const MAKS_HARI_HARIAN = 180

/** ISO (YYYY-MM-DD) dari Date lokal — pad nol komponen. */
function keISO(d: Date): string {
  const bulan = `${d.getMonth() + 1}`.padStart(2, '0')
  const hari = `${d.getDate()}`.padStart(2, '0')
  return `${d.getFullYear()}-${bulan}-${hari}`
}

/** `iso + n hari` (komponen lokal — konsisten `rentangHariTerakhir`). */
function tambahHari(iso: string, n: number): string {
  const d = parseLocalDate(iso)
  d.setDate(d.getDate() + n)
  return keISO(d)
}

/** Selisih hari kalender (`to − from`, pembulatan aman DST). */
function selisihHari(from: string, to: string): number {
  const ms = parseLocalDate(to).getTime() - parseLocalDate(from).getTime()
  return Math.round(ms / 86_400_000)
}

export interface TitikActivity {
  /** Tanggal ISO titik (harian) atau awal minggu (mingguan). */
  tanggal: string
  /** Jumlah workout pada titik tersebut (0 = celah, sah). */
  jumlah: number
}

/**
 * Deret aktivitas untuk grafik "Aktivitas" Dashboard.
 *
 * @param items   sesi dalam periode (urutan tak diandalkan)
 * @param rentang rentang periode aktif; `null` untuk `'all'`
 * @param hariIni batas atas untuk `'all'` (default `todayISO()` —
 *                disuntik agar test deterministik)
 */
export function titikActivity(
  items: SessionSummary[],
  rentang: { from: string; to: string } | null,
  hariIni: string = todayISO(),
): TitikActivity[] {
  let from: string
  let to: string
  if (rentang) {
    ;({ from, to } = rentang)
  } else {
    if (items.length === 0) return []
    const tanggal = items.map((s) => s.workoutDate).sort()
    from = tanggal[0]
    to = [tanggal[tanggal.length - 1], hariIni].sort().pop()!
  }

  const totalHari = selisihHari(from, to) + 1
  if (totalHari <= 0) return []

  // Hitung per tanggal → per bucket (hari atau minggu).
  const hitung = new Map<string, number>()
  for (const s of items) {
    if (s.workoutDate < from || s.workoutDate > to) continue
    const offset = selisihHari(from, s.workoutDate)
    const kunci = totalHari <= MAKS_HARI_HARIAN ? s.workoutDate : tambahHari(from, Math.floor(offset / 7) * 7)
    hitung.set(kunci, (hitung.get(kunci) ?? 0) + 1)
  }

  const hasil: TitikActivity[] = []
  if (totalHari <= MAKS_HARI_HARIAN) {
    for (let i = 0; i < totalHari; i++) {
      const tgl = tambahHari(from, i)
      hasil.push({ tanggal: tgl, jumlah: hitung.get(tgl) ?? 0 })
    }
  } else {
    for (let i = 0; i < totalHari; i += 7) {
      const awal = tambahHari(from, i)
      hasil.push({ tanggal: awal, jumlah: hitung.get(awal) ?? 0 })
    }
  }
  return hasil
}

export interface TitikVolume {
  id: string
  date: string
  /** Volume kategori weight training (kg); `null` = tanpa load. */
  wt: number | null
  /** Volume kategori calisthenics (kg, beban tambahan); `null` = tanpa load. */
  cal: number | null
  /** Sesi tanpa external load sama sekali → penanda, bukan 0 (§7.1). */
  tanpaBeban: boolean
}

/**
 * Deret volume per workout (urut tanggal naik §7.2) untuk grafik
 * "Volume per workout". Sesi dengan kategori tertentu tanpa load
 * menyumbang `null` (tidak jadi segmen batang); sesi tanpa load
 * sama sekali ditandai `tanpaBeban`.
 */
export function titikVolume(items: SessionSummary[]): TitikVolume[] {
  return [...items]
    .sort((a, b) => (a.workoutDate < b.workoutDate ? -1 : a.workoutDate > b.workoutDate ? 1 : 0))
    .map((s) => ({
      id: s.id,
      date: s.workoutDate,
      wt: s.volumeWeightTraining,
      cal: s.volumeCalisthenics,
      tanpaBeban: s.volume === null,
    }))
}
