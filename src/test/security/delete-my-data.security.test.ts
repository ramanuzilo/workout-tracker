// ============================================================
// EVOLTRA — test integrasi `delete_my_data()` dua akun
// (TECH_SPEC.md §13.7, backlog T5-01)
//
// Membuktikan lewat API client sungguhan + project Supabase:
//   - RPC terpasang & hanya bisa dipanggil authenticated
//     (dipanggil lewat `deleteMyData` = jalur client normal)
//   - data milik A (sesi, set, custom exercise) HILANG
//   - data milik B tidak berubah sama sekali
//   - exercise bawaan (user_id NULL) tidak ikut terhapus
//   - akun A tetap bisa login setelah data dihapus (akun tidak
//     dihapus oleh RPC — penghapusan `auth.users` = admin, §13.7)
//
// CATATAN BATASAN VERIFIKASI (§11.1): `analytics_events` sengaja
// TIDAK punya policy SELECT (KPI dibaca admin via SQL editor),
// sehingga client tidak bisa menghitung baris analytics sebelum/
// sesudah — angka selalu 0 karena RLS. Yang bisa dibuktikan di
// sini: RPC berjalan tanpa error (kebijakan `analytics_delete_own`
// dari 0006 sudah cukup untuk security invoker) — hitung baris
// analytics dilakukan admin via SQL editor bila diperlukan.
//
// Dijalankan dengan:  npm run test:security
// (konfigurasi terpisah — lihat vitest.security.config.ts)
//
// Prinsip T1-19 tetap berlaku: hanya key sisi-klien, dua akun uji,
// prefix tetap `rls-test`/`RLS-TEST`, deterministik & rerunnable.
// File berjalan BERURUTAN dengan file security lain (fileParallelism
// false) sehingga snapshot jumlah baris aman dari balapan.
// ============================================================

import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { deleteMyData } from '@/features/profile/api'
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
  proses?.stderr?.write?.(`[security] test delete_my_data DI-SKIP: ${alasan}\n`)
}

const TANGGAL_UJI = '2026-01-01' // tanggal tetap → deterministik

describe.skipIf(!lengkap)('delete_my_data dua akun — TECH_SPEC §13.7 / T5-01', () => {
  let A: AkunUji
  let B: AkunUji

  /** Snapshot jumlah baris sebelum RPC. */
  let sebelum: {
    sesiA: number
    setA: number
    customA: number
    sesiB: number
    setB: number
    customB: number
    bawaan: number
  }

  /** Jumlah baris milik akun (RLS aktif — selalu hitung milik sendiri). */
  const hitungSesi = async (k: AkunUji): Promise<number> => {
    const { count, error } = await k.client
      .from('workout_sessions')
      .select('id', { count: 'exact', head: true })
    if (error) throw new Error(`hitung workout_sessions gagal: ${error.message}`)
    return count ?? 0
  }

  const hitungSet = async (k: AkunUji): Promise<number> => {
    const { count, error } = await k.client
      .from('workout_sets')
      .select('id', { count: 'exact', head: true })
    if (error) throw new Error(`hitung workout_sets gagal: ${error.message}`)
    return count ?? 0
  }

  const hitungCustom = async (k: AkunUji): Promise<number> => {
    const { count, error } = await k.client
      .from('exercises')
      .select('id', { count: 'exact', head: true })
      .not('user_id', 'is', null)
    if (error) throw new Error(`hitung custom exercises gagal: ${error.message}`)
    return count ?? 0
  }

  const hitungBawaan = async (k: AkunUji): Promise<number> => {
    const { count, error } = await k.client
      .from('exercises')
      .select('id', { count: 'exact', head: true })
      .is('user_id', null)
    if (error) throw new Error(`hitung exercise bawaan gagal: ${error.message}`)
    return count ?? 0
  }

  /** Siapkan data lengkap milik satu akun: custom exercise + sesi
   *  + workout_exercise + set + event analytics. */
  async function siapkanData(akun: AkunUji, label: string): Promise<void> {
    const { data: ex, error: eEx } = await akun.client
      .from('exercises')
      .insert({
        user_id: akun.userId,
        name: `${PREFIX_EXERCISE}-del-${label}`,
        category: 'weight_training',
        tracking_type: 'weighted',
        is_custom: true,
      })
      .select('id')
      .single()
    if (eEx || !ex) throw new Error(`setup custom exercise ${label} gagal: ${eEx?.message ?? ''}`)

    const { data: sesi, error: eSesi } = await akun.client
      .from('workout_sessions')
      .insert({
        user_id: akun.userId,
        name: `${PREFIX_SESSION}-DEL-${label}`,
        workout_date: TANGGAL_UJI,
      })
      .select('id')
      .single()
    if (eSesi || !sesi) throw new Error(`setup sesi ${label} gagal: ${eSesi?.message ?? ''}`)

    const { error: eWe } = await akun.client.from('workout_exercises').insert({
      session_id: sesi.id,
      exercise_id: ex.id,
      exercise_order: 1,
    })
    if (eWe) throw new Error(`setup workout_exercise ${label} gagal: ${eWe.message}`)

    const { data: we, error: eWeSel } = await akun.client
      .from('workout_exercises')
      .select('id')
      .eq('session_id', sesi.id)
      .single()
    if (eWeSel || !we) throw new Error(`baca workout_exercise ${label} gagal: ${eWeSel?.message ?? ''}`)

    const { error: eSet } = await akun.client.from('workout_sets').insert({
      workout_exercise_id: we.id,
      set_number: 1,
      reps: 10,
      weight: 40,
    })
    if (eSet) throw new Error(`setup set ${label} gagal: ${eSet.message}`)

    const { error: eEv } = await akun.client.from('analytics_events').insert({
      user_id: akun.userId,
      event: 'rls-test-delete',
      props: { label },
    })
    if (eEv) throw new Error(`setup analytics ${label} gagal: ${eEv.message}`)
  }

  beforeAll(async () => {
    A = await loginAkun(konfigurasi.a)
    B = await loginAkun(konfigurasi.b)

    // Bersihkan sisa run sebelumnya → bisa dijalankan ulang.
    await bersihkanSisaData(A)
    await bersihkanSisaData(B)

    await siapkanData(A, 'a')
    await siapkanData(B, 'b')

    sebelum = {
      sesiA: await hitungSesi(A),
      setA: await hitungSet(A),
      customA: await hitungCustom(A),
      sesiB: await hitungSesi(B),
      setB: await hitungSet(B),
      customB: await hitungCustom(B),
      bawaan: await hitungBawaan(A),
    }

    // Snapshot A harus benar-benar berisi data (bukti setup valid).
    expect(sebelum.sesiA).toBeGreaterThan(0)
    expect(sebelum.setA).toBeGreaterThan(0)
    expect(sebelum.customA).toBeGreaterThan(0)
  })

  afterAll(async () => {
    // Selalu bersih → rerunnable (A sudah kosong; tetap dipanggil
    // untuk berjaga bila test gagal sebelum RPC dijalankan).
    try {
      if (A) await bersihkanSisaData(A)
      if (B) await bersihkanSisaData(B)
    } catch (e) {
      console.warn('[security] cleanup akhir gagal:', e instanceof Error ? e.message : e)
    }
  })

  it('§13.7 — data A (sesi/set/custom) hilang; data B & bawaan tidak berubah', async () => {
    // Jalur client normal (bukan raw rpc) — sekaligus menguji pemetaan
    // error api.deleteMyData; sukses = resolves tanpa AppError.
    await expect(deleteMyData(A.client)).resolves.toBeUndefined()

    // A: seluruh data workout hilang.
    expect(await hitungSesi(A)).toBe(0)
    expect(await hitungSet(A)).toBe(0)
    expect(await hitungCustom(A)).toBe(0)

    // B: jumlah baris identik dengan snapshot.
    expect(await hitungSesi(B)).toBe(sebelum.sesiB)
    expect(await hitungSet(B)).toBe(sebelum.setB)
    expect(await hitungCustom(B)).toBe(sebelum.customB)

    // Exercise bawaan (user_id NULL) tidak tersentuh.
    expect(await hitungBawaan(A)).toBe(sebelum.bawaan)
  })

  it('akun A tetap bisa login setelah data dihapus (akun tidak ikut terhapus)', async () => {
    const ulang = await loginAkun(konfigurasi.a)
    expect(ulang.userId).toBe(A.userId)
    // Data tetap kosong setelah login ulang.
    expect(await hitungSesi(ulang)).toBe(0)
    expect(await hitungCustom(ulang)).toBe(0)
  })
})
