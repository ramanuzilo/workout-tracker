// ============================================================
// EVOLTRA — integration test ringkasan Dashboard
// (TECH_SPEC.md §8.4, §8.9, backlog T3-04)
//
// Memakai PostgREST tiruan (`src/test/postgrest-tiruan.ts`) untuk
// menguji `hitungPeriode` secara end-to-end terhadap seed eksplisit:
//
// - Periode `'all'` = PENJUMLAHAN MANUAL seluruh sesi (multi-halaman,
//   limit 500 — bukan hanya halaman pertama / 30 hari).
// - Batas tanggal lokal 7/30 hari inklusif (hari ini termasuk).
// - Semua bodyweight → volume `null` (bukan 0).
// - 0 workout/0 set tetap `0`.
// - Cap 5.000 (10 halaman) → `truncated = true` (banner §8.4).
// - `countSessions` = total tanpa filter → dasar `hasAnyData`.
// - T3-09: perbandingan langsung `'all'` vs `30` — bukti data di
//   luar 30 hari ikut dihitung pada preset Semua (AC T3-09).
//
// Tanggal dibekukan (fake Date) agar batas periode deterministik.
// ============================================================

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { hitungPeriode } from '@/features/dashboard/api'
import { countSessions, listSessions } from '@/features/history/api'
import { klienPostgrestTiruan, type SesiSeed } from '@/test/postgrest-tiruan'

/** Tanggal sistem dibekukan ke 19 Des 2026 12:00 lokal (lihat beforeEach). */
function hariLalu(n: number): string {
  const d = new Date(2026, 11, 19)
  d.setDate(d.getDate() - n)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

/**
 * Seed deterministik: `i % 3 === 0` → bodyweight (volume null),
 * sisanya 2 set × 10 reps × 100 kg = 2.000 kg; `i % 2` menentukan
 * jumlah set (2 atau 3) supaya setCount bervariasi.
 */
function buatSesi(i: number, workoutDate: string): SesiSeed {
  const beban = i % 3 === 0 ? 0 : 100
  const jmlSet = i % 2 === 0 ? 2 : 3
  return {
    id: `d-${String(i).padStart(4, '0')}`,
    name: `Dash ${i}`,
    workout_date: workoutDate,
    created_at: new Date(Date.UTC(2026, 11, 1, 0, i % 60, Math.floor(i / 60))).toISOString(),
    workout_exercises: [
      { workout_sets: Array.from({ length: jmlSet }, () => ({ reps: 10, weight: beban })) },
    ],
  }
}

/** Penjumlahan manual (spec §12.5: cocok dengan hitungan manual). */
function manual(rows: SesiSeed[]) {
  let sessionCount = 0
  let setCount = 0
  let volume = 0
  let adaVolume = false
  for (const r of rows) {
    sessionCount += 1
    let volSesi = 0
    let sesiAdaLoad = false
    for (const we of r.workout_exercises) {
      for (const s of we.workout_sets) {
        setCount += 1
        if (s.weight > 0) {
          volSesi += s.reps * s.weight
          sesiAdaLoad = true
        }
      }
    }
    if (sesiAdaLoad) {
      volume += volSesi
      adaVolume = true
    }
  }
  return { sessionCount, setCount, volume: adaVolume ? volume : null }
}

function klien(rows: SesiSeed[]) {
  return klienPostgrestTiruan(rows) as unknown as NonNullable<
    Parameters<typeof hitungPeriode>[1]
  >
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 19, 12, 0, 0))
})

afterEach(() => {
  vi.useRealTimers()
})

describe("hitungPeriode 'all' — penjumlahan seluruh riwayat (T3-04)", () => {
  it('multi-halaman (501 sesi → 2 halaman) = penjumlahan manual SELURUH seed', async () => {
    // 501 baris: halaman 1 = 500 (+1 pengindik), halaman 2 = 1 baris
    const seed = Array.from({ length: 501 }, (_, i) =>
      buatSesi(i, `2026-${String((i % 12) + 1).padStart(2, '0')}-15`),
    )
    const k = klien(seed)

    const hasil = await hitungPeriode('all', k)
    const harapan = manual(seed)

    expect(hasil.sessionCount).toBe(harapan.sessionCount)
    expect(hasil.sessionCount).toBe(501) // tak terpotong di 500
    expect(hasil.setCount).toBe(harapan.setCount)
    expect(hasil.volume).toBe(harapan.volume)
    expect(hasil.truncated).toBe(false)

    // bukti benar-benar >1 halaman: baris ke-501 ada di offset 500
    const hal2 = await listSessions({ limit: 500, offset: 500 }, k)
    expect(hal2.items).toHaveLength(1)
  })

  it('cap 10 halaman (5.000 sesi) → truncated true + jumlah terbatas eksplisit', async () => {
    const seed = Array.from({ length: 5001 }, (_, i) => buatSesi(i, '2026-06-15'))

    const hasil = await hitungPeriode('all', klien(seed))

    expect(hasil.sessionCount).toBe(5000) // 10 × 500, tak lebih
    expect(hasil.truncated).toBe(true) // UI wajib banner §8.4
  })

  it('tanpa data → 0 workout, 0 set (ditampilkan), volume null', async () => {
    const hasil = await hitungPeriode('all', klien([]))

    expect(hasil).toEqual({
      period: 'all',
      sessionCount: 0,
      setCount: 0,
      volume: null,
      truncated: false,
      items: [],
    })
  })
})

describe('hitungPeriode 7/30 — batas tanggal lokal (T3-04)', () => {
  it('7 hari: hari ini & 6 hari lalu ikut; 7 hari lalu TIDAK', async () => {
    const seed = [
      buatSesi(1, hariLalu(0)), // hari ini → ikut
      buatSesi(2, hariLalu(6)), // batas bawah → ikut
      buatSesi(3, hariLalu(7)), // di luar → tidak
      buatSesi(4, hariLalu(30)), // jauh → tidak
    ]

    const hasil = await hitungPeriode(7, klien(seed))

    expect(hasil.sessionCount).toBe(2)
    expect(hasil.sessionCount).toBe(manual(seed.slice(0, 2)).sessionCount)
  })

  it('30 hari: 29 hari lalu ikut; 30 hari lalu tidak', async () => {
    const seed = [
      buatSesi(1, hariLalu(29)), // batas bawah → ikut
      buatSesi(2, hariLalu(30)), // di luar → tidak
    ]

    const hasil = await hitungPeriode(30, klien(seed))

    expect(hasil.sessionCount).toBe(1)
  })

  it('periode kosong (data hanya di luar rentang) → 0/0/null, bukan error', async () => {
    const seed = [buatSesi(1, hariLalu(400))]

    const hasil = await hitungPeriode(7, klien(seed))

    expect(hasil).toMatchObject({ sessionCount: 0, setCount: 0, volume: null })
  })
})

describe("hitungPeriode 'all' vs 30 — data di luar 30 hari ikut dihitung (T3-09)", () => {
  it("perbandingan langsung: 'all' = SELURUH sesi, 30 hari = hanya rentangnya", async () => {
    // Seed campuran: 4 sesi dalam 30 hari + 4 sesi jauh di luar
    // (31–400 hari lalu) — persis kasus AC T3-09 / §12.2 baris
    // "Dashboard: pilih Semua → angka memakai seluruh sesi".
    const dalam = [1, 5, 10, 29].map((n, i) => buatSesi(i + 1, hariLalu(n)))
    const luar = [31, 60, 120, 400].map((n, i) => buatSesi(i + 100, hariLalu(n)))
    const seed = [...dalam, ...luar]
    const k = klien(seed)

    const semua = await hitungPeriode('all', k)
    const tigaPuluh = await hitungPeriode(30, k)

    // 'all' menghitung SEMUA 8 sesi (4 di luar rentang ikut)
    expect(semua.sessionCount).toBe(8)
    expect(semua.sessionCount).toBe(manual(seed).sessionCount)
    // 30 hari hanya 4 sesi dalam rentang
    expect(tigaPuluh.sessionCount).toBe(4)
    expect(tigaPuluh.sessionCount).toBe(manual(dalam).sessionCount)

    // Volume & set 'all' MEMASUKKAN kontribusi sesi lama
    expect(semua.volume).toBe(manual(seed).volume)
    expect(semua.volume).toBeGreaterThan(manual(dalam).volume ?? 0)
    expect(tigaPuluh.volume).toBe(manual(dalam).volume)
    expect(semua.setCount).toBeGreaterThan(tigaPuluh.setCount)
    expect(semua.period).toBe('all')
  })

  it("hanya ada data lama (di luar 30 hari): 'all' tetap menghitung, 30 hari = 0", async () => {
    const seed = [400, 500].map((n, i) => buatSesi(i + 1, hariLalu(n)))
    const k = klien(seed)

    const semua = await hitungPeriode('all', k)
    const tigaPuluh = await hitungPeriode(30, k)

    expect(tigaPuluh.sessionCount).toBe(0) // rentang kosong
    expect(semua.sessionCount).toBe(2) // seluruh riwayat tetap dihitung
    expect(semua.volume).toBe(manual(seed).volume)
    expect(semua.volume).not.toBeNull()
  })
})

describe('ringkasan — bodyweight & total (T3-04)', () => {
  it('semua sesi bodyweight → volume null, bukan 0', async () => {
    // `i % 3 === 0` → semua bodyweight
    const seed = [0, 3, 6, 9].map((i) => buatSesi(i, hariLalu(1)))

    const hasil = await hitungPeriode('all', klien(seed))

    expect(hasil.sessionCount).toBe(4)
    expect(hasil.setCount).toBeGreaterThan(0)
    expect(hasil.volume).toBeNull() // null ≠ 0 (§7.1)
  })

  it('campuran bodyweight + loaded → hanya sesi loaded yang dijumlah', async () => {
    const seed = [0, 1, 2, 3, 4, 5].map((i) => buatSesi(i, hariLalu(1)))
    const harapan = manual(seed)

    const hasil = await hitungPeriode('all', klien(seed))

    expect(hasil.volume).toBe(harapan.volume)
    expect(hasil.volume).toBeGreaterThan(0) // ada sesi loaded
  })

  it('countSessions = total TANPA filter (dasar hasAnyData)', async () => {
    const seed = [
      ...[0, 1, 2].map((i) => buatSesi(i, hariLalu(1))), // dalam 7 hari
      ...[3, 4].map((i) => buatSesi(i, hariLalu(100))), // di luar
    ]
    const k = klien(seed)

    const total = await countSessions(k)
    const periode7 = await hitungPeriode(7, k)

    expect(total).toBe(5) // seluruh riwayat
    expect(periode7.sessionCount).toBe(3) // hanya 7 hari terakhir
    expect(total).not.toBe(periode7.sessionCount)
  })
})
