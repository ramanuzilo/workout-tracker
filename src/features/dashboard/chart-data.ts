// ============================================================
// EVOLTRA — data grafik Dashboard (revisi user 24 Des 2026:
// "sebelum Workout terakhir berikan grafik"; putaran 2 — keputusan
// user: Aktivitas = HEATMAP gaya GitHub, Volume = LINE CHART 2 seri)
//
// Fungsi murni (tanpa I/O) agar mudah diuji §12.1:
// - `titikActivity` — jumlah workout PER HARI pada rentang; hari
//   tanpa workout tetap muncul (count 0) sehingga celah terbaca.
//   Periode `'all'` tanpa rentang → rentang dihitung dari sesi
//   pertama sampai hari ini. Rentang panjang (> 180 hari) di-agregasi
//   per MINGGU (`satuan: 'minggu'`) agar sumbu X tetap terbaca.
// - `gridAktivitas` — menyusun titik menjadi grid heatmap: strip 1
//   baris untuk rentang pendek (≤ `MAKS_STRIP`), grid 7 baris
//   (kolom = minggu) untuk rentang panjang harian, strip untuk
//   bucket mingguan. Bentuk & mode = keputusan asisten (mandat user).
// - `titikVolume` — SATU titik per TANGGAL (dua workout sehari
//   digabung — keputusan user: line chart butuh 1 titik/tanggal),
//   volume terpecah per kategori: `wt` (weight training) & `cal`
//   (calisthenics). `tanpaBeban` = ada sesi TANPA external load pada
//   tanggal itu — ditampilkan sebagai penanda khusus, BUKAN 0 kg
//   (§7.1; kalistenik murni tidak memalsukan angka).
// ============================================================

import { round2 } from '@/lib/calculations'
import { parseLocalDate, todayISO } from '@/lib/date'
import type { SessionSummary } from '@/types/domain'

/** Batas harian: di atas ini grafik aktivitas jadi mingguan. */
export const MAKS_HARI_HARIAN = 180

/**
 * Batas mode strip heatmap: ≤ 42 titik (6 minggu — mencakup periode
 * 7/30 hari) → 1 baris; di atasnya → grid 7 baris gaya GitHub.
 */
export const MAKS_STRIP = 42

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

export interface AktivitasPeriode {
  titik: TitikActivity[]
  /** `'hari'` = per tanggal; `'minggu'` = bucket mingguan (`'all'` panjang). */
  satuan: 'hari' | 'minggu'
}

/**
 * Deret aktivitas untuk heatmap "Aktivitas" Dashboard.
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
): AktivitasPeriode {
  let from: string
  let to: string
  if (rentang) {
    ;({ from, to } = rentang)
  } else {
    if (items.length === 0) return { titik: [], satuan: 'hari' }
    const tanggal = items.map((s) => s.workoutDate).sort()
    from = tanggal[0]
    to = [tanggal[tanggal.length - 1], hariIni].sort().pop()!
  }

  const totalHari = selisihHari(from, to) + 1
  if (totalHari <= 0) return { titik: [], satuan: 'hari' }

  const mingguan = totalHari > MAKS_HARI_HARIAN

  // Hitung per tanggal → per bucket (hari atau minggu).
  const hitung = new Map<string, number>()
  for (const s of items) {
    if (s.workoutDate < from || s.workoutDate > to) continue
    const offset = selisihHari(from, s.workoutDate)
    const kunci = mingguan ? tambahHari(from, Math.floor(offset / 7) * 7) : s.workoutDate
    hitung.set(kunci, (hitung.get(kunci) ?? 0) + 1)
  }

  const titik: TitikActivity[] = []
  if (!mingguan) {
    for (let i = 0; i < totalHari; i++) {
      const tgl = tambahHari(from, i)
      titik.push({ tanggal: tgl, jumlah: hitung.get(tgl) ?? 0 })
    }
  } else {
    for (let i = 0; i < totalHari; i += 7) {
      const awal = tambahHari(from, i)
      titik.push({ tanggal: awal, jumlah: hitung.get(awal) ?? 0 })
    }
  }
  return { titik, satuan: mingguan ? 'minggu' : 'hari' }
}

// ------------------------------------------------------------
// Heatmap — penyusunan grid (keputusan user: gaya GitHub)
// ------------------------------------------------------------

export type ModeHeatmap = 'strip' | 'grid'

export interface GridAktivitas {
  mode: ModeHeatmap
  /**
   * Baris → sel. `null` = sel di luar rentang (grid mode — dirender
   * `aria-hidden`, bukan data). Strip selalu tepat 1 baris tanpa null.
   */
  baris: (TitikActivity | null)[][]
}

/**
 * Susun titik aktivitas untuk heatmap:
 * - bucket mingguan ATAU ≤ `MAKS_STRIP` titik → **strip** 1 baris;
 * - selain itu → **grid** 7 baris (baris = hari ke-0..6, kolom =
 *   minggu ke-n — kolom-major: titik[i] → baris `i % 7`, kolom
 *   `floor(i / 7)`), mirip kontribusi GitHub tapi relatif ke `from`.
 */
export function gridAktivitas(a: AktivitasPeriode): GridAktivitas {
  const { titik, satuan } = a
  if (titik.length === 0) return { mode: 'strip', baris: [[]] }
  if (satuan === 'minggu' || titik.length <= MAKS_STRIP) {
    return { mode: 'strip', baris: [titik] }
  }
  const kolom = Math.ceil(titik.length / 7)
  const baris: (TitikActivity | null)[][] = Array.from({ length: 7 }, () =>
    Array<TitikActivity | null>(kolom).fill(null),
  )
  titik.forEach((t, i) => {
    baris[i % 7][Math.floor(i / 7)] = t
  })
  return { mode: 'grid', baris }
}

// ------------------------------------------------------------
// Volume per tanggal (line chart — 1 titik per hari)
// ------------------------------------------------------------

export interface TitikVolume {
  /** Tanggal ISO (gabungan semua workout pada hari itu). */
  date: string
  /** Volume kategori weight training hari itu (kg); `null` = tanpa load. */
  wt: number | null
  /** Volume kategori calisthenics hari itu (kg, beban tambahan); `null` = tanpa load. */
  cal: number | null
  /** Ada sesi tanpa external load pada tanggal itu → penanda, bukan 0 (§7.1). */
  tanpaBeban: boolean
}

/**
 * Deret volume PER TANGGAL (urut naik §7.2) untuk line chart
 * "Volume per hari" — dua workout sehari digabung (keputusan user:
 * line butuh 1 titik per tanggal). Kategori tanpa load menyumbang
 * `null` (bukan 0); hari dengan ≥1 sesi tanpa load ditandai
 * `tanpaBeban` — penanda tetap tampil walau hari itu juga punya
 * sesi ber-beban.
 */
export function titikVolume(items: SessionSummary[]): TitikVolume[] {
  const peta = new Map<
    string,
    { wt: number; cal: number; adaWt: boolean; adaCal: boolean; tanpaBeban: boolean }
  >()
  for (const s of items) {
    let b = peta.get(s.workoutDate)
    if (!b) {
      b = { wt: 0, cal: 0, adaWt: false, adaCal: false, tanpaBeban: false }
      peta.set(s.workoutDate, b)
    }
    if (s.volumeWeightTraining !== null) {
      b.wt += s.volumeWeightTraining
      b.adaWt = true
    }
    if (s.volumeCalisthenics !== null) {
      b.cal += s.volumeCalisthenics
      b.adaCal = true
    }
    if (s.volume === null) b.tanpaBeban = true
  }
  return [...peta.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([date, b]) => ({
      date,
      wt: b.adaWt ? round2(b.wt) : null,
      cal: b.adaCal ? round2(b.cal) : null,
      tanpaBeban: b.tanpaBeban,
    }))
}
