// ============================================================
// EVOLTRA — test integrasi CRUD custom exercise dua akun
// (TECH_SPEC.md §6.3, §12.3, backlog T2-04)
//
// Memanggil fungsi API `createExercise`/`updateExercise`/
// `deleteExercise` dengan klien akun uji (A dan B) terhadap project
// Supabase sungguhan — membuktikan:
//   - create menulis `user_id = auth.uid()` + `is_custom = true`
//   - update/delete hanya menembus custom milik sendiri
//   - nama duplikat → pesan ramah (bawaan + custom sendiri)
//   - tracking terkunci bila sudah dipakai (trigger DB P0003)
//   - delete yang masih dipakai → pesan ramah (23503), bukan mentah
//
// Dijalankan dengan:  npm run test:security
// (konfigurasi terpisah — lihat vitest.security.config.ts)
//
// Prinsip T1-19 tetap berlaku: hanya key sisi-klien, dua akun uji,
// prefix tetap `rls-test`/`RLS-TEST`, deterministik & rerunnable.
// Tanpa kredensial lengkap, seluruh describe di-skip (bukan gagal).
// ============================================================

import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
  createExercise,
  deleteExercise,
  PESAN_EXERCISE,
  updateExercise,
} from '@/features/exercises/api'
import { AppError } from '@/lib/errors'
import {
  bersihkanSisaData,
  konfigurasi,
  loginAkun,
  PREFIX_EXERCISE,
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
  proses?.stderr?.write?.(`[security] test CRUD exercise DI-SKIP: ${alasan}\n`)
}

const TANGGAL_UJI = '2026-01-01' // tanggal tetap → deterministik

/** Tangkap rejection sebagai nilai agar assertion rapi. */
async function tangkap(petaka: Promise<unknown>): Promise<unknown> {
  try {
    await petaka
    return null
  } catch (e) {
    return e
  }
}

describe.skipIf(!lengkap)('CRUD custom exercise dua akun — TECH_SPEC §6.3', () => {
  let A: AkunUji
  let B: AkunUji

  /** Exercise bawaan dari seed (user_id NULL). */
  let bawaan: { id: string; name: string }
  /** Custom exercise milik B — target serangan A. */
  let customB: { id: string; name: string }
  /** Custom exercise milik A yang SUDAH dipakai di sesi A. */
  let customADipakai: { id: string; name: string }

  const namaBaru = `${PREFIX_EXERCISE}-crud-baru`
  const namaHapus = `${PREFIX_EXERCISE}-crud-hapus`
  const namaCustomB = `${PREFIX_EXERCISE}-crud-b`

  beforeAll(async () => {
    A = await loginAkun(konfigurasi.a)
    B = await loginAkun(konfigurasi.b)

    // Bersihkan sisa run sebelumnya → bisa dijalankan ulang.
    await bersihkanSisaData(A)
    await bersihkanSisaData(B)

    // Ambil satu exercise bawaan (untuk uji duplikat & penolakan update).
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

    // B: custom exercise via API (membuktikan jalur normal juga bekerja).
    const hasilB = await createExercise(
      {
        name: namaCustomB,
        category: 'weight_training',
        trackingType: 'weighted',
      },
      B.client,
    )
    customB = { id: hasilB.id, name: hasilB.name }

    // A: custom exercise yang akan dipakai di sesi A (uji 23503 + P0003).
    const hasilA = await createExercise(
      {
        name: `${PREFIX_EXERCISE}-crud-dipakai`,
        category: 'weight_training',
        trackingType: 'weighted',
      },
      A.client,
    )
    customADipakai = { id: hasilA.id, name: hasilA.name }

    // A: sesi + workout_exercise → exercise A benar-benar "dipakai".
    const { data: sesi, error: eSesi } = await A.client
      .from('workout_sessions')
      .insert({
        user_id: A.userId,
        name: `${PREFIX_SESSION}-CRUD`,
        workout_date: TANGGAL_UJI,
      })
      .select('id')
      .single()
    if (eSesi || !sesi) throw new Error(`Setup sesi A gagal: ${eSesi?.message ?? ''}`)

    const { error: eWe } = await A.client.from('workout_exercises').insert({
      session_id: sesi.id,
      exercise_id: customADipakai.id,
      exercise_order: 1,
    })
    if (eWe) throw new Error(`Setup workout_exercise A gagal: ${eWe.message}`)
  })

  afterAll(async () => {
    // Selalu bersih → rerunnable & deterministik (bahkan bila ada
    // test yang gagal di tengah jalan). Session dihapus lebih dulu
    // (cascade workout_exercises) supaya exercise bisa ikut terhapus.
    try {
      if (A) await bersihkanSisaData(A)
      if (B) await bersihkanSisaData(B)
    } catch (e) {
      console.warn('[security] cleanup akhir gagal:', e instanceof Error ? e.message : e)
    }
  })

  // ------------------------------------------------------------
  // Create — menulis user_id = auth.uid() + is_custom = true
  // ------------------------------------------------------------

  it('§6.3 — createExercise menulis user_id = A dan is_custom = true', async () => {
    const hasil = await createExercise(
      {
        name: namaBaru,
        category: 'calisthenics',
        trackingType: 'bodyweight',
      },
      A.client,
    )

    expect(hasil.isCustom).toBe(true)
    expect(hasil.name).toBe(namaBaru)

    // Verifikasi langsung ke DB: kolom user_id harus ID akun A.
    const { data: baris, error } = await A.client
      .from('exercises')
      .select('user_id, is_custom, name')
      .eq('id', hasil.id)
      .maybeSingle()
    expect(error, JSON.stringify(error)).toBeNull()
    expect(baris?.user_id, 'user_id harus auth.uid() = akun A').toBe(A.userId)
    expect(baris?.is_custom).toBe(true)

    // B tidak boleh melihat custom exercise A.
    const { data: milikB } = await B.client
      .from('exercises')
      .select('id')
      .eq('id', hasil.id)
    expect(milikB, 'custom exercise A tidak terlihat oleh B').toHaveLength(0)
  })

  it('§6.3 — nama duplikat terhadap BAWAAN → "Nama exercise sudah ada. Gunakan nama lain."', async () => {
    const galat = await tangkap(
      createExercise(
        { name: bawaan.name, category: 'weight_training', trackingType: 'weighted' },
        A.client,
      ),
    )

    expect(galat).toBeInstanceOf(AppError)
    expect((galat as AppError).code).toBe('validation')
    expect((galat as AppError).userMessage).toBe(PESAN_EXERCISE.namaDuplikat)
    // Tidak ada detail teknis yang bocor (§6.7).
    expect((galat as AppError).userMessage).not.toMatch(/constraint|duplicate|index/i)
  })

  it('§6.3 — nama duplikat terhadap custom sendiri (case + spasi) → ditolak', async () => {
    const galat = await tangkap(
      createExercise(
        { name: `  ${namaBaru.toUpperCase()}  `, category: 'weight_training', trackingType: 'weighted' },
        A.client,
      ),
    )

    expect(galat).toBeInstanceOf(AppError)
    expect((galat as AppError).userMessage).toBe(PESAN_EXERCISE.namaDuplikat)
  })

  it('§6.3 — index unik menolak duplikat yang lolos cek API (23505, jaring balapan)', async () => {
    // Meniru balapan: dua permintaan lolos `pastikanNamaUnik` bersamaan.
    // Di sini disimulasikan dengan insert langsung nama yang sama —
    // membuktikan index `exercises_custom_name_key` benar-benar aktif
    // sebagai penjaga terakhir (pemetaan 23505 → pesan ramah diuji unit).
    const { error } = await A.client.from('exercises').insert({
      user_id: A.userId,
      name: namaBaru, // sudah dipakai oleh create pertama
      category: 'weight_training',
      tracking_type: 'weighted',
      is_custom: true,
    })

    expect(error, 'insert duplikat harus ditolak index unik').not.toBeNull()
    expect(error?.code).toBe('23505')
  })

  // ------------------------------------------------------------
  // Update — hanya custom milik sendiri
  // ------------------------------------------------------------

  it('§6.3 — A update custom exercise B → not_found, nama B tetap', async () => {
    const galat = await tangkap(
      updateExercise(
        customB.id,
        { name: `${PREFIX_EXERCISE}-diretas`, category: 'weight_training', trackingType: 'weighted' },
        A.client,
      ),
    )

    expect(galat).toBeInstanceOf(AppError)
    expect((galat as AppError).code).toBe('not_found')

    const { data: cek } = await B.client
      .from('exercises')
      .select('name')
      .eq('id', customB.id)
      .maybeSingle()
    expect(cek?.name, 'nama custom B tidak boleh berubah').toBe(customB.name)
  })

  it('§6.3 — A update exercise bawaan → not_found, nama bawaan tetap', async () => {
    const galat = await tangkap(
      updateExercise(
        bawaan.id,
        { name: `${PREFIX_EXERCISE}-bawaan-diubah`, category: 'weight_training', trackingType: 'weighted' },
        A.client,
      ),
    )

    expect(galat).toBeInstanceOf(AppError)
    expect((galat as AppError).code).toBe('not_found')

    const { data: cek } = await A.client
      .from('exercises')
      .select('name')
      .eq('id', bawaan.id)
      .maybeSingle()
    expect(cek?.name, 'nama exercise bawaan tetap').toBe(bawaan.name)
  })

  it('§6.3 — A update custom sendiri yang sudah dipakai: nama boleh, tracking terkunci', async () => {
    // 1. Nama/category berubah → sukses.
    const namaBaruDipakai = `${PREFIX_EXERCISE}-crud-dipakai-2`
    const hasil = await updateExercise(
      customADipakai.id,
      { name: namaBaruDipakai, category: 'calisthenics', trackingType: 'weighted' },
      A.client,
    )
    expect(hasil.name).toBe(namaBaruDipakai)
    customADipakai.name = namaBaruDipakai

    // 2. Tracking type berubah pada exercise yang sudah dipakai → ditolak
    //    dengan pesan ramah (pra-check API; trigger DB P0003 adalah
    //    jaring pengaman bila balapan).
    const galat = await tangkap(
      updateExercise(
        customADipakai.id,
        { name: namaBaruDipakai, category: 'calisthenics', trackingType: 'bodyweight' },
        A.client,
      ),
    )

    expect(galat).toBeInstanceOf(AppError)
    expect((galat as AppError).code).toBe('validation')
    expect((galat as AppError).userMessage).toBe(PESAN_EXERCISE.trackingTerkunci)
    expect((galat as AppError).userMessage).not.toMatch(/P0003|trigger|plpgsql/i)

    // Tracking type asli tidak berubah.
    const { data: cek } = await A.client
      .from('exercises')
      .select('tracking_type')
      .eq('id', customADipakai.id)
      .maybeSingle()
    expect(cek?.tracking_type).toBe('weighted')
  })

  // ------------------------------------------------------------
  // Delete — hanya custom milik sendiri; restrict bila dipakai
  // ------------------------------------------------------------

  it('§6.3 — A delete custom exercise B → not_found, B masih memilikinya', async () => {
    const galat = await tangkap(deleteExercise(customB.id, A.client))

    expect(galat).toBeInstanceOf(AppError)
    expect((galat as AppError).code).toBe('not_found')

    const { data: cek } = await B.client
      .from('exercises')
      .select('id')
      .eq('id', customB.id)
    expect(cek, 'custom exercise B masih ada').toHaveLength(1)
  })

  it('§6.3 — A delete exercise bawaan → not_found, bawaan tetap ada', async () => {
    const galat = await tangkap(deleteExercise(bawaan.id, A.client))

    expect(galat).toBeInstanceOf(AppError)
    expect((galat as AppError).code).toBe('not_found')

    const { data: cek } = await A.client
      .from('exercises')
      .select('id')
      .eq('id', bawaan.id)
    expect(cek, 'exercise bawaan tidak bisa dihapus').toHaveLength(1)
  })

  it('§6.3 — delete exercise yang masih dipakai → pesan ramah, bukan error mentah (23503)', async () => {
    const galat = await tangkap(deleteExercise(customADipakai.id, A.client))

    expect(galat).toBeInstanceOf(AppError)
    expect((galat as AppError).code).toBe('validation')
    expect((galat as AppError).userMessage).toBe(PESAN_EXERCISE.hapusTerpakai)
    expect((galat as AppError).userMessage).not.toMatch(/constraint|foreign|23503|restrict/i)

    // Exercise tetap ada.
    const { data: cek } = await A.client
      .from('exercises')
      .select('id')
      .eq('id', customADipakai.id)
    expect(cek).toHaveLength(1)
  })

  it('§6.3 — delete custom sendiri yang bebas → sukses dan hilang dari daftar', async () => {
    const dibuat = await createExercise(
      { name: namaHapus, category: 'weight_training', trackingType: 'weighted' },
      A.client,
    )

    await expect(deleteExercise(dibuat.id, A.client)).resolves.toBeUndefined()

    const { data: cek } = await A.client
      .from('exercises')
      .select('id')
      .eq('id', dibuat.id)
    expect(cek, 'exercise yang dihapus tidak boleh tersisa').toHaveLength(0)

    // Menghapus dua kali → not_found (bukan error aneh).
    const galat = await tangkap(deleteExercise(dibuat.id, A.client))
    expect((galat as AppError).code).toBe('not_found')
  })
})
