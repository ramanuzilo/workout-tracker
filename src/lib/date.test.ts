// ============================================================
// EVOLTRA — uji utilitas tanggal (TECH_SPEC.md §7.4, backlog
// T2-09)
//
// Fokus verifikasi task: pergantian bulan/tahun dan timezone.
// Test timezone memakai `process.env.TZ` runtime (Node
// menghormatinya) — `America/Los_Angeles` (offset negatif)
// diskriminatif: implementasi yang memakai `toISOString()`/parsing
// UTC akan GAGAL (tanggal geser sehari), implementasi lokal lulus.
// ============================================================

import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  defaultSessionName,
  formatDateID,
  formatMonthID,
  formatRentangID,
  formatTanggalPendek,
  parseLocalDate,
  rentangHariTerakhir,
  todayISO,
} from './date'

// Akses `process.env` tanpa `@types/node` (di luar daftar §3.3) —
// pola sama dengan src/test/security/harness.ts. Objek `env`
// di-capture sekali; objek yang sama hidup selama test berjalan
// sehingga tulisan TZ ikut berlaku untuk `Date` berikutnya.
const envProses: Record<string, string | undefined> | undefined = (
  globalThis as { process?: { env?: Record<string, string | undefined> } }
).process?.env

const TZ_ASLI = envProses?.TZ

function pulihkanTZ() {
  if (!envProses) return
  if (TZ_ASLI === undefined) delete envProses.TZ
  else envProses.TZ = TZ_ASLI
}

/** Jalankan test dengan timezone tertentu; kembalikan setelahnya. */
function denganTZ(tz: string, jalankan: () => void) {
  if (envProses) envProses.TZ = tz
  try {
    jalankan()
  } finally {
    pulihkanTZ()
  }
}

afterEach(() => {
  vi.useRealTimers()
  pulihkanTZ()
})

describe('parseLocalDate — tanpa pergeseran UTC (§7.4)', () => {
  it('komponen lokal persis sama dengan input (bulan & tahun)', () => {
    const d = parseLocalDate('2026-01-01')
    expect(d.getFullYear()).toBe(2026)
    expect(d.getMonth()).toBe(0) // Januari = 0
    expect(d.getDate()).toBe(1)
    expect(d.getHours()).toBe(0) // tengah malam lokal, bukan UTC
    expect(d.getMinutes()).toBe(0)
  })

  it('pergantian bulan: 31 Des → bulan 11, hari 31', () => {
    const d = parseLocalDate('2026-12-31')
    expect(d.getFullYear()).toBe(2026)
    expect(d.getMonth()).toBe(11)
    expect(d.getDate()).toBe(31)
  })

  it('pergantian tahun: 1 Jan tahun berikutnya', () => {
    const d = parseLocalDate('2027-01-01')
    expect(d.getFullYear()).toBe(2027)
    expect(d.getMonth()).toBe(0)
    expect(d.getDate()).toBe(1)
  })

  it('timezone offset negatif (LA): TIDAK geser sehari (diskriminatif)', () => {
    denganTZ('America/Los_Angeles', () => {
      const d = parseLocalDate('2026-01-01')
      // Parsing UTC (`new Date('2026-01-01')`) akan menghasilkan
      // 31 Des 2025 pukul 16:00 lokal → GAGAL test ini.
      expect(d.getFullYear()).toBe(2026)
      expect(d.getMonth()).toBe(0)
      expect(d.getDate()).toBe(1)
      expect(d.getHours()).toBe(0)
    })
  })

  it('timezone offset positif (Tokyo): tetap tepat tengah malam lokal', () => {
    denganTZ('Asia/Tokyo', () => {
      const d = parseLocalDate('2026-12-31')
      expect(d.getDate()).toBe(31)
      expect(d.getHours()).toBe(0)
    })
  })
})

describe('todayISO — tanggal lokal, bukan UTC (§7.4)', () => {
  it('mengikuti komponen lokal pada waktu yang diketahui', () => {
    vi.useFakeTimers()
    // Tepat sebelum pergantian tahun versi LOKAL (WIB/positif):
    // UTC-nya masih 2026-12-31 — todayISO harus tetap lokal.
    vi.setSystemTime(new Date(2026, 11, 31, 23, 59, 59))
    expect(todayISO()).toBe('2026-12-31')
  })

  it('pergantian tahun lokal: 00:30 tanggal 1 Januari → tahun baru', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2027, 0, 1, 0, 30, 0))
    expect(todayISO()).toBe('2027-01-01')
  })

  it('timezone negatif (LA): 02:00 UTC 1 Jan = 31 Des 18:00 lokal', () => {
    denganTZ('America/Los_Angeles', () => {
      vi.useFakeTimers()
      vi.setSystemTime(new Date('2026-01-01T02:00:00Z'))
      // `toISOString()` akan menghasilkan '2026-01-01' → GAGAL test
      // ini; versi lokal benar: 2026-01-01 02:00 UTC = 2025-12-31 18:00.
      expect(todayISO()).toBe('2025-12-31')
    })
  })

  it('satu hari setelahnya di LA kembali ke tanggal yang benar', () => {
    denganTZ('America/Los_Angeles', () => {
      vi.useFakeTimers()
      vi.setSystemTime(new Date('2026-01-01T10:00:00Z')) // LA: 02:00
      expect(todayISO()).toBe('2026-01-01')
    })
  })
})

describe('formatDateID — format bahasa Indonesia + rollover (§7.4)', () => {
  it('format dasar: "5 Des 2026"', () => {
    expect(formatDateID('2026-12-05')).toBe('5 Des 2026')
  })

  it('pergantian bulan: 31 Des 2026', () => {
    expect(formatDateID('2026-12-31')).toBe('31 Des 2026')
  })

  it('pergantian tahun: 1 Jan 2027', () => {
    expect(formatDateID('2027-01-01')).toBe('1 Jan 2027')
  })

  it('bulan lain memakai nama Indonesia (Juli → "Jul", Mei → "Mei")', () => {
    expect(formatDateID('2026-07-04')).toBe('4 Jul 2026')
    expect(formatDateID('2026-05-10')).toBe('10 Mei 2026')
  })

  it('timezone negatif (LA): hasil sama, tidak bergeser sehari', () => {
    denganTZ('America/Los_Angeles', () => {
      expect(formatDateID('2026-01-01')).toBe('1 Jan 2026')
      expect(formatDateID('2026-12-31')).toBe('31 Des 2026')
    })
  })
})

describe('formatMonthID — label kelompok bulan History (D11)', () => {
  it('format dasar: "Desember 2026"', () => {
    expect(formatMonthID('2026-12-05')).toBe('Desember 2026')
  })

  it('pergantian bulan/tahun: "Januari 2027"', () => {
    expect(formatMonthID('2027-01-01')).toBe('Januari 2027')
  })

  it('bulan lain memakai nama Indonesia penuh (Juli → "Juli")', () => {
    expect(formatMonthID('2026-07-04')).toBe('Juli 2026')
    expect(formatMonthID('2026-05-10')).toBe('Mei 2026')
  })
})

describe('rentangHariTerakhir — preset filter History (§6.7, T3-03)', () => {
  it('7 hari: from = today − 6, to = today (hari ini termasuk)', () => {
    expect(rentangHariTerakhir(7, '2026-12-19')).toEqual({
      from: '2026-12-13',
      to: '2026-12-19',
    })
  })

  it('30 hari: from = today − 29 (bukan −30)', () => {
    expect(rentangHariTerakhir(30, '2026-12-19')).toEqual({
      from: '2026-11-20',
      to: '2026-12-19',
    })
  })

  it('90 hari melewati batas tahun', () => {
    expect(rentangHariTerakhir(90, '2026-01-05')).toEqual({
      from: '2025-10-08',
      to: '2026-01-05',
    })
  })

  it('rollover tahun: 7 hari dari 5 Jan → 30 Des tahun sebelumnya', () => {
    expect(rentangHariTerakhir(7, '2026-01-05')).toEqual({
      from: '2025-12-30',
      to: '2026-01-05',
    })
  })

  it('hari = 1 → from === to (rentang sehari)', () => {
    expect(rentangHariTerakhir(1, '2026-12-19')).toEqual({
      from: '2026-12-19',
      to: '2026-12-19',
    })
  })

  it('default today memakai todayISO() lokal', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 19, 12, 0, 0))
    expect(rentangHariTerakhir(7)).toEqual({ from: '2026-12-13', to: '2026-12-19' })
  })

  it('timezone negatif (LA): mengikuti todayISO lokal, tidak geser sehari', () => {
    denganTZ('America/Los_Angeles', () => {
      vi.useFakeTimers()
      vi.setSystemTime(new Date('2026-01-01T02:00:00Z')) // LA: 31 Des 18:00
      // Implementasi UTC akan memakai today '2026-01-01' → GAGAL;
      // lokal: today 2025-12-31 → from 2025-12-25.
      expect(rentangHariTerakhir(7)).toEqual({
        from: '2025-12-25',
        to: '2025-12-31',
      })
    })
  })
})

describe('defaultSessionName — nama default mengikuti tanggal (§7.4)', () => {
  it('"Workout 5 Des 2026" untuk 2026-12-05', () => {
    expect(defaultSessionName('2026-12-05')).toBe('Workout 5 Des 2026')
  })

  it('rollover tahun: "Workout 1 Jan 2027"', () => {
    expect(defaultSessionName('2027-01-01')).toBe('Workout 1 Jan 2027')
  })

  it('timezone negatif (LA) tidak mengubah nama', () => {
    denganTZ('America/Los_Angeles', () => {
      expect(defaultSessionName('2026-12-31')).toBe('Workout 31 Des 2026')
    })
  })
})

describe('formatRentangID — helper periode Dashboard (§9.2, T3-05)', () => {
  it('bulan & tahun sama: "13–19 Des 2026"', () => {
    expect(formatRentangID('2026-12-13', '2026-12-19')).toBe('13–19 Des 2026')
  })

  it('tahun sama, bulan beda: "29 Nov–5 Des 2026" ( tahun hanya di akhir)', () => {
    expect(formatRentangID('2026-11-29', '2026-12-05')).toBe('29 Nov–5 Des 2026')
  })

  it('tahun beda: "30 Des 2025–2 Jan 2026" (kedua ujung bertahun)', () => {
    expect(formatRentangID('2025-12-30', '2026-01-02')).toBe('30 Des 2025–2 Jan 2026')
  })

  it('from === to: format tanggal tunggal, bukan "19–19"', () => {
    expect(formatRentangID('2026-12-19', '2026-12-19')).toBe('19 Des 2026')
  })

  it('bulan Indonesia (Mei) memakai nama lokal', () => {
    expect(formatRentangID('2026-05-01', '2026-05-31')).toBe('1–31 Mei 2026')
  })

  it('timezone negatif (LA) tidak menggeser batas hari', () => {
    denganTZ('America/Los_Angeles', () => {
      expect(formatRentangID('2026-12-13', '2026-12-19')).toBe('13–19 Des 2026')
    })
  })
})

describe('formatTanggalPendek — label sumbu X chart (T3-07)', () => {
  it('format pendek "5 Des" tanpa tahun (§6.8 — muat di 360 px)', () => {
    expect(formatTanggalPendek('2026-12-05')).toBe('5 Des')
    expect(formatTanggalPendek('2026-11-10')).toBe('10 Nov')
  })

  it('bulan Indonesia (Mei) + timezone negatif tidak menggeser tanggal', () => {
    expect(formatTanggalPendek('2026-05-10')).toBe('10 Mei')
    denganTZ('America/Los_Angeles', () => {
      expect(formatTanggalPendek('2026-12-31')).toBe('31 Des')
    })
  })
})
