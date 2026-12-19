// ============================================================
// EVOLTRA — integration test pagination History
// (TECH_SPEC.md §6.6, backlog T3-01 + T3-03)
//
// Backend PostgREST TIRUAN in-memory yang meniru semantik query
// `listSessions`: filter `gte`/`lte` pada kolom date (string ISO),
// sort multi-kunci (`workout_date desc`, `created_at desc`), dan
// `range(a, b)` inklusif. Deterministik — seed dibuat dengan
// tanggal & created_at eksplisit (tanpa jam/tanggal acak, tanpa
// urutan acak).
//
// Yang diverifikasi:
// - Halaman 1 (limit 30) = 30 baris terurut, `hasMore` true.
// - Halaman 2 (offset 30) = sisa baris, `hasMore` false; gabungan
//   kedua halaman = seluruh seed urut persis (komparator manual).
// - Tie-break `created_at` hanya menentukan URUTAN DALAM tanggal
//   yang sama — tidak menaikkan sesi tanggal lama di atas tanggal
//   baru (meski created_at-nya lebih baru).
// - Filter `from`/`to` memotong tepat pada batas tanggal & urutan
//   tetap.
// - Agregasi per item (exerciseCount/setCount/volume) cocok dengan
//   hitungan manual; sesi bodyweight-only → volume `null`.
// - Alur preset filter T3-03: `rentangHariTerakhir` → `listSessions`
//   (7/30/90 hari, Semua, Kustom valid/kosong) dan `countSessions`
//   = total TANPA filter (counter tak terpengaruh filter).
// ============================================================

import { describe, expect, it } from 'vitest'
import { countSessions, listSessions } from '@/features/history/api'
import { rentangHariTerakhir } from '@/lib/date'

// ------------------------------------------------------------
// PostgREST tiruan (semantik §6.6)
// ------------------------------------------------------------

interface SesiSeed {
  id: string
  name: string
  workout_date: string
  created_at: string
  workout_exercises: { workout_sets: { reps: number; weight: number }[] }[]
}

interface Kueri {
  filters: { col: keyof SesiSeed; op: 'gte' | 'lte'; v: string }[]
  orders: { col: keyof SesiSeed; asc: boolean }[]
  range: [number, number] | null
  /** Opsi `select(..., {count, head})` — untuk `countSessions`. */
  head: { count?: string; head?: boolean } | null
}

/** Client tiruan: `from().select().order().order().range()[.gte/.lte]` + await. */
function klienPostgrestTiruan(rows: SesiSeed[]) {
  return {
    from: (_tabel: string) => {
      const q: Kueri = { filters: [], orders: [], range: null, head: null }
      const b = {
        select: (_s: string, opts?: { count?: string; head?: boolean }) => {
          q.head = opts ?? null
          return b
        },
        order: (col: keyof SesiSeed, opts?: { ascending?: boolean }) => {
          q.orders.push({ col, asc: opts?.ascending !== false })
          return b
        },
        range: (a: number, z: number) => {
          q.range = [a, z]
          return b
        },
        gte: (col: keyof SesiSeed, v: string) => {
          q.filters.push({ col, op: 'gte', v })
          return b
        },
        lte: (col: keyof SesiSeed, v: string) => {
          q.filters.push({ col, op: 'lte', v })
          return b
        },
        then: (
          onOk: (v: { data: SesiSeed[] | null; error: null; count?: number }) => unknown,
          onErr?: (e: unknown) => unknown,
        ) => {
          let out = rows.filter((r) =>
            q.filters.every((f) =>
              f.op === 'gte' ? (r[f.col] as string) >= f.v : (r[f.col] as string) <= f.v,
            ),
          )
          // `head: true` → hanya count yang dikirim (tanpa baris data)
          if (q.head?.head) {
            return Promise.resolve({ data: null, error: null, count: out.length }).then(
              onOk,
              onErr,
            )
          }
          out = [...out].sort((a, b2) => {
            for (const o of q.orders) {
              const av = a[o.col] as string
              const bv = b2[o.col] as string
              if (av === bv) continue
              const cmp = av < bv ? -1 : 1
              return o.asc ? cmp : -cmp
            }
            return 0
          })
          if (q.range) out = out.slice(q.range[0], q.range[1] + 1)
          return Promise.resolve({ data: out, error: null }).then(onOk, onErr)
        },
      }
      return b
    },
  }
}

// ------------------------------------------------------------
// Seed deterministik: 35 sesi, 7 tanggal (5 per tanggal),
// created_at unik & berurutan per indeks.
// ------------------------------------------------------------

const N = 35

function buatSeed(): SesiSeed[] {
  return Array.from({ length: N }, (_, i) => {
    const workout_date = `2026-12-${String(18 - Math.floor(i / 5)).padStart(2, '0')}`
    const created_at = new Date(Date.UTC(2026, 11, 1, 0, i, 0)).toISOString()
    const pola = i % 5
    const workout_exercises =
      pola === 0
        ? // bodyweight-only → volume null (§7.1)
          [{ workout_sets: [{ reps: 15, weight: 0 }] }]
        : pola === 1
          ? // 1.100 kg + bodyweight (count tetap, volume dari loaded saja)
            [
              {
                workout_sets: [
                  { reps: 10, weight: 60 },
                  { reps: 8, weight: 62.5 },
                ],
              },
              { workout_sets: [{ reps: 12, weight: 0 }] },
            ]
          : // 1 set 5×100 = 500 kg
            [{ workout_sets: [{ reps: 5, weight: 100 }] }]
    return {
      id: `s-${String(i).padStart(2, '0')}`,
      name: `T301 Seed ${i}`,
      workout_date,
      created_at,
      workout_exercises,
    }
  })
}

/** Komparator manual §6.6 — urutan yang diharapkan dari index DB. */
function urutManual(rows: SesiSeed[]): SesiSeed[] {
  return [...rows].sort((a, b) => {
    if (a.workout_date !== b.workout_date) {
      return a.workout_date < b.workout_date ? 1 : -1 // date desc
    }
    if (a.created_at !== b.created_at) {
      return a.created_at < b.created_at ? 1 : -1 // created_at desc
    }
    return 0
  })
}

const SEED = buatSeed()
const URUT = urutManual(SEED)

/** Client baru per panggilan (state query tidak bocor antar test). */
function klienBaru() {
  return klienPostgrestTiruan(SEED) as unknown as NonNullable<
    Parameters<typeof listSessions>[1]
  >
}

describe('listSessions — pagination & urutan (integration T3-01)', () => {
  it('halaman 1: 30 baris terurut (date desc → created_at desc), hasMore true', async () => {
    const hasil = await listSessions({}, klienBaru())

    expect(hasil.items).toHaveLength(30)
    expect(hasil.hasMore).toBe(true)

    // urutan persis komparator manual atas seluruh seed
    expect(hasil.items.map((s) => s.id)).toEqual(URUT.slice(0, 30).map((s) => s.id))
    // titik awal = sesi tanggal terbaru, created_at terbaru dalam tanggal itu
    expect(hasil.items[0]).toMatchObject({ workoutDate: '2026-12-18', id: 's-04' })
  })

  it('halaman 2 (offset 30): sisa 5 baris, hasMore false; gabungan = seed urut penuh', async () => {
    const hal1 = await listSessions({}, klienBaru())
    const hal2 = await listSessions({ offset: 30 }, klienBaru())

    expect(hal2.items).toHaveLength(5)
    expect(hal2.hasMore).toBe(false)

    const gabung = [...hal1.items, ...hal2.items]
    expect(gabung).toHaveLength(N)
    expect(new Set(gabung.map((s) => s.id)).size).toBe(N) // tanpa duplikat
    expect(gabung.map((s) => s.id)).toEqual(URUT.map((s) => s.id))
  })

  it('tie-break created_at hanya di dalam tanggal yang sama (bukan tanggal lama naik)', async () => {
    const hasil = await listSessions({ limit: 12 }, klienBaru())

    // 5 sesi 18 Des, 5 sesi 17 Des, 2 sesi 16 Des — urut tanggal
    // menang walau created_at sesi 17–12 Des LEBIH BARU dari 18 Des.
    expect(hasil.items.map((s) => s.workoutDate)).toEqual([
      ...Array(5).fill('2026-12-18'),
      ...Array(5).fill('2026-12-17'),
      ...Array(2).fill('2026-12-16'),
    ])
    // dalam 18 Des: created_at desc → s-04 (paling baru) lebih dulu
    expect(hasil.items.slice(0, 5).map((s) => s.id)).toEqual([
      's-04',
      's-03',
      's-02',
      's-01',
      's-00',
    ])
  })

  it('limit kecil → hasMore mengikuti sisa baris di offset tersebut', async () => {
    const hal1 = await listSessions({ limit: 5 }, klienBaru())
    const halAkhir = await listSessions({ limit: 5, offset: 30 }, klienBaru())

    expect(hal1.items).toHaveLength(5)
    expect(hal1.hasMore).toBe(true)
    expect(halAkhir.items).toHaveLength(5)
    expect(halAkhir.hasMore).toBe(false)
    expect(halAkhir.items.map((s) => s.id)).toEqual(URUT.slice(30, 35).map((s) => s.id))
  })
})

describe('listSessions — filter tanggal ISO (integration T3-01)', () => {
  it('from + to: memotong tepat pada batas (inklusif) & urutan tetap', async () => {
    const hasil = await listSessions(
      { from: '2026-12-14', to: '2026-12-16' },
      klienBaru(),
    )

    const expected = URUT.filter(
      (s) => s.workout_date >= '2026-12-14' && s.workout_date <= '2026-12-16',
    )
    expect(hasil.items.map((s) => s.id)).toEqual(expected.map((s) => s.id))
    expect(hasil.items).toHaveLength(15) // 3 tanggal × 5 sesi
    expect(hasil.items.every((s) => s.workoutDate >= '2026-12-14')).toBe(true)
    expect(hasil.items.every((s) => s.workoutDate <= '2026-12-16')).toBe(true)
    expect(hasil.hasMore).toBe(false)
  })

  it('from saja → semua sesi >= batas, terurut', async () => {
    const hasil = await listSessions({ from: '2026-12-17' }, klienBaru())

    const expected = URUT.filter((s) => s.workout_date >= '2026-12-17')
    expect(hasil.items.map((s) => s.id)).toEqual(expected.map((s) => s.id))
    expect(hasil.items).toHaveLength(10)
    expect(hasil.hasMore).toBe(false)
  })

  it('rentang tanpa data → items kosong, hasMore false (bukan error)', async () => {
    const hasil = await listSessions(
      { from: '2026-01-01', to: '2026-01-31' },
      klienBaru(),
    )

    expect(hasil).toEqual({ items: [], hasMore: false })
  })

  it('filter + pagination bersama: halaman 1 dari rentang terkecil', async () => {
    const hasil = await listSessions(
      { from: '2026-12-16', limit: 4, offset: 4 },
      klienBaru(),
    )

    const expected = URUT.filter((s) => s.workout_date >= '2026-12-16')
    expect(hasil.items.map((s) => s.id)).toEqual(expected.slice(4, 8).map((s) => s.id))
    expect(hasil.items).toHaveLength(4)
    expect(hasil.hasMore).toBe(true) // 15 rentang − 8 terambil = 7 sisa
  })
})

describe('listSessions — agregasi client per item (integration T3-01)', () => {
  it('exerciseCount/setCount/volume cocok hitungan manual tiap sesi', async () => {
    const hasil = await listSessions({ limit: N }, klienBaru())

    for (const item of hasil.items) {
      const seed = SEED.find((s) => s.id === item.id)!
      const setCount = seed.workout_exercises.reduce(
        (n, we) => n + we.workout_sets.length,
        0,
      )
      const adaLoad = seed.workout_exercises.some((we) =>
        we.workout_sets.some((s) => s.weight > 0),
      )
      const volumeManual = adaLoad
        ? seed.workout_exercises.reduce(
            (n, we) =>
              n + we.workout_sets.reduce((m, s) => m + s.reps * s.weight, 0),
            0,
          )
        : null

      expect(item.exerciseCount).toBe(seed.workout_exercises.length)
      expect(item.setCount).toBe(setCount)
      expect(item.volume).toBe(volumeManual)
    }

    // pola seed: 1 dari 5 sesi bodyweight-only → null; 2 dari 5 → 1.100
    const nulls = hasil.items.filter((s) => s.volume === null)
    const ribu = hasil.items.filter((s) => s.volume === 1100)
    expect(nulls).toHaveLength(7) // i % 5 === 0 → 7 sesi
    expect(ribu).toHaveLength(7) // i % 5 === 1 → 7 sesi
    expect(hasil.items.filter((s) => s.volume === 500)).toHaveLength(21)
  })
})

describe('alur filter preset History (integration T3-03)', () => {
  // Seed: 5 sesi per tanggal, 12–18 Des 2026 (35 total).

  it('preset 7 hari (today 18 Des): from 12 Des INKLUSIF → seluruh seed urut', async () => {
    const r = rentangHariTerakhir(7, '2026-12-18')
    expect(r).toEqual({ from: '2026-12-12', to: '2026-12-18' })

    const hasil = await listSessions({ ...r, limit: N }, klienBaru())

    // from = batas awal seed → jika eksklusif, 5 sesi 12 Des hilang
    expect(hasil.items).toHaveLength(N)
    expect(hasil.items.map((s) => s.id)).toEqual(URUT.map((s) => s.id))
    expect(hasil.hasMore).toBe(false)
  })

  it('preset 7 hari (today 14 Des) → hanya 12–14 Des (15 sesi), urutan tetap', async () => {
    const r = rentangHariTerakhir(7, '2026-12-14')
    expect(r).toEqual({ from: '2026-12-08', to: '2026-12-14' })

    const hasil = await listSessions(r, klienBaru())

    const expected = URUT.filter((s) => s.workout_date <= '2026-12-14')
    expect(hasil.items.map((s) => s.id)).toEqual(expected.map((s) => s.id))
    expect(hasil.items).toHaveLength(15) // 3 tanggal × 5 sesi
    expect(hasil.items.every((s) => s.workoutDate >= '2026-12-12')).toBe(true)
    expect(hasil.items.every((s) => s.workoutDate <= '2026-12-14')).toBe(true)
    expect(hasil.hasMore).toBe(false)
  })

  it('preset 30 hari → seluruh seed; default limit 30 → hasMore + halaman 2', async () => {
    const r = rentangHariTerakhir(30, '2026-12-18')
    expect(r).toEqual({ from: '2026-11-19', to: '2026-12-18' })

    const hal1 = await listSessions(r, klienBaru())
    const hal2 = await listSessions({ ...r, offset: 30 }, klienBaru())

    expect(hal1.items).toHaveLength(30)
    expect(hal1.hasMore).toBe(true)
    expect(hal2.items).toHaveLength(5)
    expect(hal2.hasMore).toBe(false)
    expect([...hal1.items, ...hal2.items].map((s) => s.id)).toEqual(
      URUT.map((s) => s.id),
    )
  })

  it('preset 90 hari melewati pergantian tahun → seed tetap ikut', async () => {
    const r = rentangHariTerakhir(90, '2027-01-15')
    expect(r).toEqual({ from: '2026-10-18', to: '2027-01-15' })

    const hasil = await listSessions({ ...r, limit: N }, klienBaru())

    expect(hasil.items).toHaveLength(N)
    expect(hasil.items.map((s) => s.id)).toEqual(URUT.map((s) => s.id))
  })

  it('Semua (tanpa filter) → seluruh seed + pagination tetap berlaku', async () => {
    const hal1 = await listSessions({ limit: 30 }, klienBaru())
    const hal2 = await listSessions({ limit: 30, offset: 30 }, klienBaru())

    expect(hal1.items).toHaveLength(30)
    expect(hal1.hasMore).toBe(true)
    expect(hal2.items).toHaveLength(5)
    expect([...hal1.items, ...hal2.items].map((s) => s.id)).toEqual(
      URUT.map((s) => s.id),
    )
  })

  it('Kustom valid → potong tepat 14–16 Des; Kustom di luar rentang → kosong', async () => {
    const valid = await listSessions(
      { from: '2026-12-14', to: '2026-12-16' },
      klienBaru(),
    )
    expect(valid.items).toHaveLength(15)
    expect(valid.items.every((s) => s.workoutDate <= '2026-12-16')).toBe(true)

    // rentang tanpa data → empty filter (items kosong, bukan error)
    const kosong = await listSessions(
      { from: '2026-01-01', to: '2026-01-31' },
      klienBaru(),
    )
    expect(kosong).toEqual({ items: [], hasMore: false })
  })

  it('countSessions = TOTAL tanpa filter (35) walau daftar terfilter 15 — angka di luar daftar tak berubah', async () => {
    const total = await countSessions(klienBaru())
    const daftar = await listSessions(
      { from: '2026-12-14', to: '2026-12-16' },
      klienBaru(),
    )

    expect(total).toBe(N)
    expect(daftar.items).toHaveLength(15)
    expect(total).not.toBe(daftar.items.length)
  })
})
