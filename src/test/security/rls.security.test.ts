// ============================================================
// EVOLTRA — test security/RLS dua akun (TECH_SPEC.md §12.3,
// backlog T1-19)
//
// Akun uji A dan B login sungguhan lalu saling menyerang: membaca,
// mengubah, menghapus, dan menyisipkan data milik user lain.
// Setiap skenario memakai assertion jumlah baris ATAU error.
//
// Dijalankan dengan:  npm run test:security
// (konfigurasi terpisah — lihat vitest.security.config.ts)
//
// Tanpa kredensial lengkap / anon key valid, seluruh describe
// di-skip dengan pesan jelas (bukan gagal) — lihat harness.ts.
// ============================================================

import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
  bersihkanSisaData,
  klienDasar,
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
  proses?.stderr?.write?.(`[security] test RLS DI-SKIP: ${alasan}\n`)
}

// ------------------------------------------------------------
// Probe tabel analytics_events: belum ada di migrasi yang sudah
// dieksekusi (migrasi analytics menyusul) → skenario terakhir
// di-skip khusus bila tabelnya belum dibuat (PGRST205).
// Pakai GET, bukan HEAD: respons HEAD 404 tanpa body sehingga
// supabase-js tidak membaca errornya.
// ------------------------------------------------------------
let analyticsAda = true
if (lengkap) {
  const { error } = await klienDasar().from('analytics_events').select('id').limit(1)
  analyticsAda = !(error && error.code === 'PGRST205')
}

const TANGGAL_UJI = '2026-01-01' // tanggal tetap → deterministik

describe.skipIf(!lengkap)('RLS dua akun — TECH_SPEC §12.3', () => {
  let A: AkunUji
  let B: AkunUji

  // Data milik B (target serangan A)
  let sesiB: { id: string }
  let weB: { id: string }
  let setB: { id: string }
  // Data milik A
  let sesiA: { id: string }
  let weA: { id: string }
  let setA: { id: string }
  let customA: { id: string }
  // Custom exercise milik B (dibuat oleh B)
  let customB: { id: string }
  // Exercise bawaan (user_id NULL) dari seed
  let bawaan: { id: string; name: string }

  const namaSessionA = `${PREFIX_SESSION}-A`
  const namaSessionB = `${PREFIX_SESSION}-B`
  const namaCustomA = `${PREFIX_EXERCISE}-custom-a`
  const namaCustomB = `${PREFIX_EXERCISE}-custom-b`

  beforeAll(async () => {
    A = await loginAkun(konfigurasi.a)
    B = await loginAkun(konfigurasi.b)

    // Bersihkan sisa run sebelumnya → bisa dijalankan ulang.
    await bersihkanSisaData(A)
    await bersihkanSisaData(B)

    // Exercise bawaan dari seed (T1-07: 21 baris).
    const { data: daftarBawaan, error: eBawaan } = await B.client
      .from('exercises')
      .select('id, name')
      .is('user_id', null)
      .limit(1)
      .maybeSingle()
    if (eBawaan || !daftarBawaan) {
      throw new Error(`Seed exercise bawaan tidak ditemukan: ${eBawaan?.message ?? 'tanpa data'}`)
    }
    bawaan = daftarBawaan

    // B: sesi → workout_exercise → set (rantai data penuh).
    const { data: sb, error: eSb } = await B.client
      .from('workout_sessions')
      .insert({ user_id: B.userId, name: namaSessionB, workout_date: TANGGAL_UJI })
      .select('id')
      .single()
    if (eSb || !sb) throw new Error(`Setup sesi B gagal: ${eSb?.message ?? ''}`)
    sesiB = sb

    const { data: web, error: eWeb } = await B.client
      .from('workout_exercises')
      .insert({ session_id: sesiB.id, exercise_id: bawaan.id, exercise_order: 1 })
      .select('id')
      .single()
    if (eWeb || !web) throw new Error(`Setup workout_exercise B gagal: ${eWeb?.message ?? ''}`)
    weB = web

    const { data: stb, error: eStb } = await B.client
      .from('workout_sets')
      .insert({ workout_exercise_id: weB.id, set_number: 1, reps: 8, weight: 60 })
      .select('id')
      .single()
    if (eStb || !stb) throw new Error(`Setup set B gagal: ${eStb?.message ?? ''}`)
    setB = stb

    // B: custom exercise (target pembacaan/pemakaian A).
    const { data: cb, error: eCb } = await B.client
      .from('exercises')
      .insert({
        user_id: B.userId,
        name: namaCustomB,
        category: 'weight_training',
        tracking_type: 'weighted',
        is_custom: true,
      })
      .select('id')
      .single()
    if (eCb || !cb) throw new Error(`Setup custom exercise B gagal: ${eCb?.message ?? ''}`)
    customB = cb

    // A: sesi + child rows (untuk skenario cascade), custom exercise.
    const { data: sa, error: eSa } = await A.client
      .from('workout_sessions')
      .insert({ user_id: A.userId, name: namaSessionA, workout_date: TANGGAL_UJI })
      .select('id')
      .single()
    if (eSa || !sa) throw new Error(`Setup sesi A gagal: ${eSa?.message ?? ''}`)
    sesiA = sa

    const { data: wea, error: eWea } = await A.client
      .from('workout_exercises')
      .insert({ session_id: sesiA.id, exercise_id: bawaan.id, exercise_order: 1 })
      .select('id')
      .single()
    if (eWea || !wea) throw new Error(`Setup workout_exercise A gagal: ${eWea?.message ?? ''}`)
    weA = wea

    const { data: sta, error: eSta } = await A.client
      .from('workout_sets')
      .insert({ workout_exercise_id: weA.id, set_number: 1, reps: 5, weight: 100 })
      .select('id')
      .single()
    if (eSta || !sta) throw new Error(`Setup set A gagal: ${eSta?.message ?? ''}`)
    setA = sta

    const { data: ca, error: eCa } = await A.client
      .from('exercises')
      .insert({
        user_id: A.userId,
        name: namaCustomA,
        category: 'calisthenics',
        tracking_type: 'bodyweight',
        is_custom: true,
      })
      .select('id')
      .single()
    if (eCa || !ca) throw new Error(`Setup custom exercise A gagal: ${eCa?.message ?? ''}`)
    customA = ca
  })

  afterAll(async () => {
    // Selalu bersih → rerunnable & deterministik (bahkan bila ada
    // test yang gagal di tengah jalan).
    try {
      if (A) await bersihkanSisaData(A)
      if (B) await bersihkanSisaData(B)
    } catch (e) {
      console.warn('[security] cleanup akhir gagal:', e instanceof Error ? e.message : e)
    }
  })

  // ------------------------------------------------------------
  // Baca — A tidak boleh melihat data B
  // ------------------------------------------------------------

  it('§12.3 — A select session milik B → 0 baris (milik sendiri tetap terlihat)', async () => {
    const { data: milikB, error: e1 } = await A.client
      .from('workout_sessions')
      .select('id')
      .eq('id', sesiB.id)
    expect(e1, JSON.stringify(e1)).toBeNull()
    expect(milikB).toHaveLength(0)

    const { data: milikA } = await A.client
      .from('workout_sessions')
      .select('id')
      .eq('id', sesiA.id)
    expect(milikA, 'sanity: session milik A sendiri harus terlihat').toHaveLength(1)
  })

  it('§12.3 — A select workout_exercises milik B → 0 baris', async () => {
    const { data, error } = await A.client
      .from('workout_exercises')
      .select('id')
      .eq('session_id', sesiB.id)
    expect(error, JSON.stringify(error)).toBeNull()
    expect(data).toHaveLength(0)
  })

  it('§12.3 — A select workout_sets milik B → 0 baris', async () => {
    const { data, error } = await A.client
      .from('workout_sets')
      .select('id')
      .eq('workout_exercise_id', weB.id)
    expect(error, JSON.stringify(error)).toBeNull()
    expect(data).toHaveLength(0)

    const { data: milikSendiri } = await A.client
      .from('workout_sets')
      .select('id')
      .eq('id', setA.id)
    expect(milikSendiri, 'sanity: set milik A sendiri harus terlihat').toHaveLength(1)
  })

  it('§12.3 — A select custom exercise milik B → 0 baris', async () => {
    const { data: milikB, error: e1 } = await A.client
      .from('exercises')
      .select('id')
      .eq('id', customB.id)
    expect(e1, JSON.stringify(e1)).toBeNull()
    expect(milikB).toHaveLength(0)

    const { data: milikA } = await A.client
      .from('exercises')
      .select('id')
      .eq('id', customA.id)
    expect(milikA, 'sanity: custom exercise milik A sendiri harus terlihat').toHaveLength(1)
  })

  // ------------------------------------------------------------
  // Ubah — A tidak boleh mengubah data B / exercise bawaan
  // ------------------------------------------------------------

  it('§12.3 — A update session milik B → 0 baris terpengaruh, nama B tetap', async () => {
    const { data, error } = await A.client
      .from('workout_sessions')
      .update({ name: `${PREFIX_SESSION}-DIRETAS` })
      .eq('id', sesiB.id)
      .select('id')
    expect(error, JSON.stringify(error)).toBeNull()
    expect(data).toHaveLength(0)

    const { data: cekB } = await B.client
      .from('workout_sessions')
      .select('name')
      .eq('id', sesiB.id)
    expect(cekB?.[0]?.name, 'nama session B tidak boleh berubah').toBe(namaSessionB)
  })

  it('§12.3 — A update custom exercise milik B → 0 baris, nama B tetap', async () => {
    const { data, error } = await A.client
      .from('exercises')
      .update({ name: `${PREFIX_EXERCISE}-DIRETAS` })
      .eq('id', customB.id)
      .select('id')
    expect(error, JSON.stringify(error)).toBeNull()
    expect(data).toHaveLength(0)

    const { data: cekB } = await B.client
      .from('exercises')
      .select('name')
      .eq('id', customB.id)
    expect(cekB?.[0]?.name, 'nama custom exercise B tidak boleh berubah').toBe(namaCustomB)
  })

  it('§12.3 — A update built-in exercise (user_id NULL) → 0 baris, nama bawaan tetap', async () => {
    const { data, error } = await A.client
      .from('exercises')
      .update({ name: `${PREFIX_EXERCISE}-bawaan-diubah` })
      .eq('id', bawaan.id)
      .select('id')
    expect(error, JSON.stringify(error)).toBeNull()
    expect(data, 'built-in exercise tidak boleh diubah siapa pun').toHaveLength(0)

    const { data: cek } = await B.client
      .from('exercises')
      .select('name')
      .eq('id', bawaan.id)
    expect(cek?.[0]?.name, 'nama exercise bawaan tetap').toBe(bawaan.name)
  })

  // ------------------------------------------------------------
  // Hapus — A tidak boleh menghapus data B
  // ------------------------------------------------------------

  it('§12.3 — A delete session milik B → 0 baris, data B utuh', async () => {
    const { data, error } = await A.client
      .from('workout_sessions')
      .delete()
      .eq('id', sesiB.id)
      .select('id')
    expect(error, JSON.stringify(error)).toBeNull()
    expect(data).toHaveLength(0)

    const { data: cekSesi } = await B.client
      .from('workout_sessions')
      .select('id')
      .eq('id', sesiB.id)
    expect(cekSesi, 'session B masih ada').toHaveLength(1)

    const { data: cekSet } = await B.client
      .from('workout_sets')
      .select('id')
      .eq('id', setB.id)
    expect(cekSet, 'set B tidak ikut terhapus').toHaveLength(1)
  })

  it('§12.3 — A delete custom exercise milik B → 0 baris, B masih memilikinya', async () => {
    const { data, error } = await A.client
      .from('exercises')
      .delete()
      .eq('id', customB.id)
      .select('id')
    expect(error, JSON.stringify(error)).toBeNull()
    expect(data).toHaveLength(0)

    const { data: cek } = await B.client
      .from('exercises')
      .select('id')
      .eq('id', customB.id)
    expect(cek, 'custom exercise B masih ada').toHaveLength(1)
  })

  // ------------------------------------------------------------
  // Sisip — A tidak boleh menulis ke data B / memakai data B
  // ------------------------------------------------------------

  it('§12.3 — A insert set ke workout_exercise milik B → ditolak (error)', async () => {
    const { data, error } = await A.client
      .from('workout_sets')
      .insert({ workout_exercise_id: weB.id, set_number: 99, reps: 10, weight: 999 })
      .select('id')
    expect(error, 'insert set ke data B harus menghasilkan error RLS').not.toBeNull()
    expect(data ?? []).toHaveLength(0)

    const { data: cek } = await B.client
      .from('workout_sets')
      .select('id')
      .eq('workout_exercise_id', weB.id)
    expect(cek, 'set B tidak bertambah').toHaveLength(1)
  })

  it('§12.3 — A insert workout_exercise ke session milik B → ditolak (error)', async () => {
    const { data, error } = await A.client
      .from('workout_exercises')
      .insert({ session_id: sesiB.id, exercise_id: bawaan.id, exercise_order: 2 })
      .select('id')
    expect(error, 'insert child ke session B harus menghasilkan error RLS').not.toBeNull()
    expect(data ?? []).toHaveLength(0)
  })

  it('§12.3 — A memakai custom exercise B di sesi A → ditolak (error)', async () => {
    const { data, error } = await A.client
      .from('workout_exercises')
      .insert({ session_id: sesiA.id, exercise_id: customB.id, exercise_order: 2 })
      .select('id')
    expect(error, 'exercise B tidak boleh dipakai di sesi A').not.toBeNull()
    expect(data ?? []).toHaveLength(0)
  })

  it('§12.3 — A insert exercise dengan user_id B → ditolak (error)', async () => {
    const { data, error } = await A.client
      .from('exercises')
      .insert({
        user_id: B.userId,
        name: `${PREFIX_EXERCISE}-penyusup`,
        category: 'weight_training',
        tracking_type: 'weighted',
        is_custom: true,
      })
      .select('id')
    expect(error, 'insert exercise dengan user_id lain harus menghasilkan error RLS').not.toBeNull()
    expect(data ?? []).toHaveLength(0)
  })

  // ------------------------------------------------------------
  // Cascade — hapus session A menghapus child rows
  // ------------------------------------------------------------

  it('§12.3 — Delete session A → child rows ikut terhapus (bukti fisik)', async () => {
    // 1. Hapus session A (harus berhasil — data milik sendiri).
    const { data: terhapus, error: eHapus } = await A.client
      .from('workout_sessions')
      .delete()
      .eq('id', sesiA.id)
      .select('id')
    expect(eHapus, JSON.stringify(eHapus)).toBeNull()
    expect(terhapus, 'session A sendiri harus bisa dihapus').toHaveLength(1)

    // 2. "Hidupkan kembali" session dengan id yang sama. Bila child
    //    rows TIDAK ikut ter-cascade, weA/setA akan terlihat lagi
    //    di langkah 3 (policy select melihat session yang dimiliki A).
    const { data: bangkit, error: eBangkit } = await A.client
      .from('workout_sessions')
      .insert({ id: sesiA.id, user_id: A.userId, name: `${namaSessionA}-ulang`, workout_date: TANGGAL_UJI })
      .select('id')
      .single()
    expect(eBangkit, JSON.stringify(eBangkit)).toBeNull()
    expect(bangkit?.id).toBe(sesiA.id)

    // 3. Anaknya harus SUDAH terhapus secara fisik → 0 baris.
    const { data: anakSesi, error: eAnak } = await A.client
      .from('workout_exercises')
      .select('id')
      .eq('session_id', sesiA.id)
    expect(eAnak, JSON.stringify(eAnak)).toBeNull()
    expect(anakSesi, 'workout_exercise ikut terhapus bersama session').toHaveLength(0)

    const { data: anakSet, error: eSet } = await A.client
      .from('workout_sets')
      .select('id')
      .eq('workout_exercise_id', weA.id)
    expect(eSet, JSON.stringify(eSet)).toBeNull()
    expect(anakSet, 'workout_set ikut terhapus bersama session').toHaveLength(0)

    // 4. Data B tidak terpengaruh.
    const { data: sesiBAda } = await B.client
      .from('workout_sessions')
      .select('id')
      .eq('id', sesiB.id)
    expect(sesiBAda, 'data B tidak terpengaruh cascade A').toHaveLength(1)
  })

  // ------------------------------------------------------------
  // analytics_events — tidak ada policy SELECT (§12.3)
  // ------------------------------------------------------------

  it.skipIf(!analyticsAda)(
    '§12.3 — A select analytics_events → 0 baris (tidak ada policy SELECT)',
    async () => {
      const { data, error } = await A.client.from('analytics_events').select('id').limit(10)
      expect(error, JSON.stringify(error)).toBeNull()
      expect(data, 'tanpa policy SELECT, baris tidak boleh terbaca').toHaveLength(0)
    },
  )

  it.skipIf(!analyticsAda)(
    '§11.1 — A insert event miliknya sendiri → SUKSES (policy analytics_insert_own)',
    async () => {
      const { error } = await A.client.from('analytics_events').insert({
        user_id: A.userId,
        event: 'set_logged',
        props: { trackingType: 'weighted' },
      })
      expect(error, JSON.stringify(error)).toBeNull()

      // Bersihkan lewat policy analytics_delete_own (insert + delete
      // tanpa SELECT — id tidak terbaca, jadi filter event + user).
      const { error: eHapus } = await A.client
        .from('analytics_events')
        .delete()
        .eq('event', 'set_logged')
        .eq('user_id', A.userId)
      expect(eHapus, JSON.stringify(eHapus)).toBeNull()
    },
  )

  it.skipIf(!analyticsAda)(
    '§11.1 — A insert event dengan user_id B → DITOLAK RLS (with check 42501)',
    async () => {
      const { error } = await A.client.from('analytics_events').insert({
        user_id: B.userId,
        event: 'sign_up',
        props: {},
      })
      expect(error, 'insert lintas user harus ditolak').not.toBeNull()
      expect(error?.code).toBe('42501')
    },
  )
})
