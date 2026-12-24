// ============================================================
// EVOLTRA — test constraint DB + transaksi RPC (TECH_SPEC.md
// §12.4, backlog T4-10)
//
// Melengkapi baris §12.4 yang BELUM tercakup test lain:
// - constraint check `workout_sets` (reps > 0, weight >= 0) → 23514
// - index unik `set_number` / `exercise_order` → 23505
// - RPC `save_workout_session`: payload tanpa exercise / exercise
//   tanpa set → P0001
// - **rollback penuh**: satu set invalid di tengah payload → seluruh
//   transaksi dibatalkan, TIDAK ada data parsial (create & edit)
//
// Baris §12.4 lain sudah tercakup di file lain:
// - 23503 hapus dipakai, nama duplikat 23505, tracking lock P0003
//   → exercise-crud.security.test.ts
// - analytics lintas user → rls.security.test.ts (T4-08)
//
// Dijalankan dengan:  npm run test:security
// Tanpa kredensial lengkap / anon key valid, seluruh describe
// di-skip dengan pesan jelas (bukan gagal) — lihat harness.ts.
// ============================================================

import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
  bersihkanSisaData,
  konfigurasi,
  loginAkun,
  PREFIX_SESSION,
  type AkunUji,
} from './harness'

const { lengkap, alasan } = konfigurasi
if (!lengkap) {
  // Ditulis langsung ke stderr (bukan console) karena output console
  // saat fase koleksi ditangkap vitest dan tidak tampil di log.
  const proses = (
    globalThis as { process?: { stderr?: { write?: (teks: string) => void } } }
  ).process
  proses?.stderr?.write?.(`[security] test constraint DI-SKIP: ${alasan}\n`)
}

const TANGGAL_UJI = '2026-01-02' // tanggal tetap → deterministik

describe.skipIf(!lengkap)('Constraint DB & transaksi RPC — TECH_SPEC §12.4', () => {
  let A: AkunUji
  // Exercise bawaan (user_id NULL) dari seed
  let bawaan: { id: string; name: string }
  // Data uji langsung: sesi → workout_exercise (order 1) → set (nomor 1)
  let sesi: { id: string }
  let we: { id: string }

  const namaSesi = `${PREFIX_SESSION}-constraint`

  /** Jumlah sesi uji (prefix `RLS-TEST`) milik A — bukti tanpa data parsial. */
  async function jumlahSesiUji(): Promise<number> {
    const { count, error } = await A.client
      .from('workout_sessions')
      .select('id', { count: 'exact', head: true })
      .like('name', `${PREFIX_SESSION}%`)
    if (error) throw new Error(`Hitung sesi uji gagal: ${error.message}`)
    return count ?? 0
  }

  beforeAll(async () => {
    A = await loginAkun(konfigurasi.a)

    // Bersihkan sisa run sebelumnya → bisa dijalankan ulang.
    await bersihkanSisaData(A)

    // Exercise bawaan dari seed (T1-07: 21 baris).
    const { data: daftarBawaan, error: eBawaan } = await A.client
      .from('exercises')
      .select('id, name')
      .is('user_id', null)
      .limit(1)
      .maybeSingle()
    if (eBawaan || !daftarBawaan) {
      throw new Error(`Seed exercise bawaan tidak ditemukan: ${eBawaan?.message ?? 'tanpa data'}`)
    }
    bawaan = daftarBawaan

    // Sesi A + workout_exercise (order 1) + set (nomor 1) sebagai
    // dasar uji constraint (duplikat & nilai invalid).
    const { data: sa, error: eSa } = await A.client
      .from('workout_sessions')
      .insert({ user_id: A.userId, name: namaSesi, workout_date: TANGGAL_UJI })
      .select('id')
      .single()
    if (eSa || !sa) throw new Error(`Setup sesi gagal: ${eSa?.message ?? ''}`)
    sesi = sa

    const { data: web, error: eWeb } = await A.client
      .from('workout_exercises')
      .insert({ session_id: sesi.id, exercise_id: bawaan.id, exercise_order: 1 })
      .select('id')
      .single()
    if (eWeb || !web) throw new Error(`Setup workout_exercise gagal: ${eWeb?.message ?? ''}`)
    we = web

    const { data: sta, error: eSta } = await A.client
      .from('workout_sets')
      .insert({ workout_exercise_id: we.id, set_number: 1, reps: 8, weight: 60 })
      .select('id')
      .single()
    if (eSta || !sta) throw new Error(`Setup set gagal: ${eSta?.message ?? ''}`)
  })

  afterAll(async () => {
    // Selalu bersih → rerunnable & deterministik (bahkan bila ada
    // test yang gagal di tengah jalan).
    try {
      if (A) await bersihkanSisaData(A)
    } catch (e) {
      console.warn('[security] cleanup akhir gagal:', e instanceof Error ? e.message : e)
    }
  })

  // ------------------------------------------------------------
  // Constraint check `workout_sets` (0001_schema.sql) → 23514
  // ------------------------------------------------------------

  it('§12.4 — reps = 0 ditolak (23514)', async () => {
    const { error } = await A.client
      .from('workout_sets')
      .insert({ workout_exercise_id: we.id, set_number: 90, reps: 0, weight: 60 })
    expect(error?.code).toBe('23514')

    // Baris benar-benar tidak tersimpan.
    const { data } = await A.client
      .from('workout_sets')
      .select('id')
      .eq('workout_exercise_id', we.id)
      .eq('set_number', 90)
    expect(data ?? []).toHaveLength(0)
  })

  it('§12.4 — reps negatif ditolak (23514)', async () => {
    const { error } = await A.client
      .from('workout_sets')
      .insert({ workout_exercise_id: we.id, set_number: 91, reps: -1, weight: 60 })
    expect(error?.code).toBe('23514')
  })

  it('§12.4 — weight < 0 ditolak (23514)', async () => {
    const { error } = await A.client
      .from('workout_sets')
      .insert({ workout_exercise_id: we.id, set_number: 92, reps: 8, weight: -1 })
    expect(error?.code).toBe('23514')
  })

  it('§12.4 — set_number duplikat dalam satu exercise ditolak (23505)', async () => {
    // Set nomor 1 sudah ada dari setup → index unik jaring terakhir.
    const { error } = await A.client
      .from('workout_sets')
      .insert({ workout_exercise_id: we.id, set_number: 1, reps: 5, weight: 100 })
    expect(error?.code).toBe('23505')

    const { data } = await A.client
      .from('workout_sets')
      .select('id, reps')
      .eq('workout_exercise_id', we.id)
      .eq('set_number', 1)
    // Tetap satu baris dengan data asli (reps 8) — duplikat menolak.
    expect(data).toHaveLength(1)
    expect(data?.[0]?.reps).toBe(8)
  })

  it('§12.4 — exercise_order duplikat dalam sesi ditolak (23505)', async () => {
    const { error } = await A.client
      .from('workout_exercises')
      .insert({ session_id: sesi.id, exercise_id: bawaan.id, exercise_order: 1 })
    expect(error?.code).toBe('23505')

    const { data } = await A.client
      .from('workout_exercises')
      .select('id')
      .eq('session_id', sesi.id)
      .eq('exercise_order', 1)
    expect(data ?? []).toHaveLength(1)
  })

  // ------------------------------------------------------------
  // RPC save_workout_session — payload tidak lengkap → P0001
  // ------------------------------------------------------------

  it('§12.4 — RPC payload tanpa exercise ditolak (P0001 workout_requires_exercise)', async () => {
    const { error } = await A.client.rpc('save_workout_session', {
      p_payload: {
        id: null,
        name: `${PREFIX_SESSION}-rpc-kosong`,
        workout_date: TANGGAL_UJI,
        notes: '',
        exercises: [],
      },
    })
    expect(error?.code).toBe('P0001')
    expect(error?.message).toContain('workout_requires_exercise')

    // Tidak ada sesi tersimpan (guard dijalankan sebelum insert).
    const { data } = await A.client
      .from('workout_sessions')
      .select('id')
      .eq('name', `${PREFIX_SESSION}-rpc-kosong`)
    expect(data ?? []).toHaveLength(0)
  })

  it('§12.4 — RPC exercise tanpa set ditolak (P0001 exercise_requires_set)', async () => {
    const { error } = await A.client.rpc('save_workout_session', {
      p_payload: {
        id: null,
        name: `${PREFIX_SESSION}-rpc-tanpa-set`,
        workout_date: TANGGAL_UJI,
        notes: '',
        exercises: [{ exercise_id: bawaan.id, sets: [] }],
      },
    })
    expect(error?.code).toBe('P0001')
    expect(error?.message).toContain('exercise_requires_set')

    // Rollback: sesi yang sempat di-insert ikut hilang.
    const { data } = await A.client
      .from('workout_sessions')
      .select('id')
      .eq('name', `${PREFIX_SESSION}-rpc-tanpa-set`)
    expect(data ?? []).toHaveLength(0)
  })

  // ------------------------------------------------------------
  // Rollback penuh — satu set invalid di tengah payload (AC T4-10)
  // ------------------------------------------------------------

  it('§12.4 — set invalid di tengah payload CREATE → seluruh transaksi rollback, tanpa data parsial', async () => {
    const namaCreate = `${PREFIX_SESSION}-rpc-rollback-baru`
    const sebelum = await jumlahSesiUji()

    // Set pertama valid (tersimpan sementara di dalam transaksi),
    // set kedua invalid (reps = 0) → 23514 di tengah loop.
    const { error } = await A.client.rpc('save_workout_session', {
      p_payload: {
        id: null,
        name: namaCreate,
        workout_date: TANGGAL_UJI,
        notes: '',
        exercises: [
          {
            exercise_id: bawaan.id,
            sets: [
              { reps: 8, weight: 60 },
              { reps: 0, weight: 60 },
            ],
          },
        ],
      },
    })
    expect(error?.code).toBe('23514')

    // Sesi TIDAK tersimpan (plpgsql = satu transaksi → rollback).
    expect(await jumlahSesiUji()).toBe(sebelum)
    const { data } = await A.client
      .from('workout_sessions')
      .select('id')
      .eq('name', namaCreate)
    expect(data ?? []).toHaveLength(0)
  })

  it('§12.4 — set invalid saat EDIT → data lama persis utuh (tanpa data parsial)', async () => {
    // 1. Buat sesi valid via RPC (create) → jadi target edit.
    const namaAsli = `${PREFIX_SESSION}-rpc-edit`
    const { data: idBaru, error: eCreate } = await A.client.rpc('save_workout_session', {
      p_payload: {
        id: null,
        name: namaAsli,
        workout_date: TANGGAL_UJI,
        notes: 'catatan asli',
        exercises: [
          {
            exercise_id: bawaan.id,
            sets: [{ reps: 8, weight: 60 }],
          },
        ],
      },
    })
    expect(eCreate).toBeNull()
    expect(typeof idBaru).toBe('string')
    const idSesi = idBaru as string

    // 2. Edit dengan payload invalid di tengah: nama berubah + set
    //    kedua reps = 0. RPC meng-update nama & menghapus child rows
    //    SEBELUM loop set → bila tidak rollback, data lama hilang.
    const { error } = await A.client.rpc('save_workout_session', {
      p_payload: {
        id: idSesi,
        name: `${PREFIX_SESSION}-rpc-edit-BARU`,
        workout_date: '2026-02-02',
        notes: 'catatan baru',
        exercises: [
          {
            exercise_id: bawaan.id,
            sets: [
              { reps: 5, weight: 50 },
              { reps: 0, weight: 50 },
            ],
          },
        ],
      },
    })
    expect(error?.code).toBe('23514')

    // 3. Bukti rollback penuh: nama, tanggal, catatan, exercise,
    //    dan set SEMUA persis seperti sebelum edit.
    const { data: sesi } = await A.client
      .from('workout_sessions')
      .select('name, workout_date, notes')
      .eq('id', idSesi)
      .single()
    expect(sesi?.name).toBe(namaAsli)
    expect(sesi?.workout_date).toBe(TANGGAL_UJI)
    expect(sesi?.notes).toBe('catatan asli')

    const { data: daftarWe } = await A.client
      .from('workout_exercises')
      .select('id, exercise_order')
      .eq('session_id', idSesi)
    expect(daftarWe ?? []).toHaveLength(1)
    expect(daftarWe?.[0]?.exercise_order).toBe(1)

    const { data: daftarSet } = await A.client
      .from('workout_sets')
      .select('set_number, reps, weight')
      .eq('workout_exercise_id', daftarWe?.[0]?.id ?? '')
      .order('set_number')
    expect(daftarSet ?? []).toHaveLength(1)
    expect(daftarSet?.[0]?.set_number).toBe(1)
    expect(daftarSet?.[0]?.reps).toBe(8)
    expect(Number(daftarSet?.[0]?.weight)).toBe(60)

    // 4. Sesi edit valid tetap mungkin (rollback bukan larangan edit).
    const { error: eEditValid } = await A.client.rpc('save_workout_session', {
      p_payload: {
        id: idSesi,
        name: namaAsli,
        workout_date: TANGGAL_UJI,
        notes: 'catatan asli',
        exercises: [
          {
            exercise_id: bawaan.id,
            sets: [
              { reps: 8, weight: 60 },
              { reps: 6, weight: 65 },
            ],
          },
        ],
      },
    })
    expect(eEditValid).toBeNull()

    // RPC menghapus & membuat ulang workout_exercises → ambil id BARU.
    const { data: weAkhir } = await A.client
      .from('workout_exercises')
      .select('id')
      .eq('session_id', idSesi)
      .single()
    const { data: setAkhir } = await A.client
      .from('workout_sets')
      .select('set_number, reps, weight')
      .eq('workout_exercise_id', weAkhir?.id ?? '')
      .order('set_number')
    expect(setAkhir ?? []).toHaveLength(2)
    expect(setAkhir?.[1]?.reps).toBe(6)
    expect(Number(setAkhir?.[1]?.weight)).toBe(65)
  })
})
