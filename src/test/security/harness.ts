// ============================================================
// EVOLTRA — harness test security/RLS (TECH_SPEC.md §12.3,
// backlog T1-19)
//
// Test memakai DUA akun uji sungguhan (A dan B) terhadap project
// Supabase. Konfigurasi dibaca dari `.env.local` / environment:
//
//   VITE_SUPABASE_URL            — URL project (sudah dipakai app)
//   VITE_SUPABASE_ANON_KEY       — anon key (sudah dipakai app)
//   SECURITY_TEST_EMAIL_A        — akun uji A
//   SECURITY_TEST_PASSWORD_A
//   SECURITY_TEST_EMAIL_B        — akun uji B
//   SECURITY_TEST_PASSWORD_B
//
// Prinsip (backlog T1-19):
// - JANGAN PERNAH memakai project production / service-role key:
//   key diverifikasi sebagai key sisi-klien (JWT `role === "anon"`
//   atau publishable key `sb_publishable_…`); bila bukan, seluruh
//   suite di-skip dengan pesan jelas.
// - Tanpa konfigurasi lengkap, test di-skip (bukan gagal) agar
//   `npm run test:security` tetap hijau di mesin tanpa kredensial.
// - Deterministik & bisa dijalankan ulang: semua data uji memakai
//   prefix tetap (`RLS-TEST`) yang dibersihkan sebelum setup.
// ============================================================

import { createClient, type SupabaseClient } from '@supabase/supabase-js'
// `?raw` (Vite) — tanpa modul `node:fs` agar tidak butuh @types/node
// yang tidak ada di daftar dependensi §3.3.
import envMentah from '../../../.env.local?raw'

// ------------------------------------------------------------
// Baca environment: `.env.local` lalu process.env (process.env
// menang bila diset di shell/CI).
// ------------------------------------------------------------

function bacaEnvLokal(): Record<string, string> {
  const hasil: Record<string, string> = {}
  for (const baris of envMentah.split('\n')) {
    const cocok = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/.exec(baris)
    if (!cocok || baris.trim().startsWith('#')) continue
    hasil[cocok[1]] = cocok[2].replace(/^['"]|['"]$/g, '')
  }
  return hasil
}

const envLokal = bacaEnvLokal()

// Akses `process.env` tanpa `@types/node` (di luar daftar §3.3).
const envProses: Record<string, string | undefined> =
  (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env ?? {}

const ambil = (kunci: string): string => envProses[kunci] ?? envLokal[kunci] ?? ''

/** Decode payload JWT tanpa verifikasi signature (hanya untuk cek klaim). */
function klaimJwt(token: string): Record<string, unknown> | null {
  const bagian = token.split('.')[1]
  if (!bagian) return null
  try {
    const base64 = bagian.replace(/-/g, '+').replace(/_/g, '/')
    const biner = atob(base64)
    const byte = Uint8Array.from(biner, (c) => c.charCodeAt(0))
    return JSON.parse(new TextDecoder().decode(byte)) as Record<string, unknown>
  } catch {
    return null
  }
}

export interface Kredensial {
  email: string
  password: string
}

export interface Konfigurasi {
  url: string
  anonKey: string
  a: Kredensial
  b: Kredensial
  /** true bila semua variabel terisi DAN key benar-benar sisi-klien. */
  lengkap: boolean
  /** Alasan skip yang ditampilkan bila `lengkap` false. */
  alasan: string
}

const url = ambil('VITE_SUPABASE_URL')
const anonKey = ambil('VITE_SUPABASE_ANON_KEY')

const kredensialA: Kredensial = {
  email: ambil('SECURITY_TEST_EMAIL_A'),
  password: ambil('SECURITY_TEST_PASSWORD_A'),
}
const kredensialB: Kredensial = {
  email: ambil('SECURITY_TEST_EMAIL_B'),
  password: ambil('SECURITY_TEST_PASSWORD_B'),
}

function periksaKonfigurasi(): { lengkap: boolean; alasan: string } {
  const hilang: string[] = []
  if (!url) hilang.push('VITE_SUPABASE_URL')
  if (!anonKey) hilang.push('VITE_SUPABASE_ANON_KEY')
  if (!kredensialA.email) hilang.push('SECURITY_TEST_EMAIL_A')
  if (!kredensialA.password) hilang.push('SECURITY_TEST_PASSWORD_A')
  if (!kredensialB.email) hilang.push('SECURITY_TEST_EMAIL_B')
  if (!kredensialB.password) hilang.push('SECURITY_TEST_PASSWORD_B')
  if (hilang.length > 0) {
    return {
      lengkap: false,
      alasan: `konfigurasi security test belum lengkap — isi dulu: ${hilang.join(', ')}`,
    }
  }

  // Pengaman: hanya key sisi-klien yang boleh dipakai. Service-role
  // key melewati RLS → hasil test tidak berarti (dan membahayakan
  // data). Dua format dikenal:
  // - JWT legacy dengan klaim `role: "anon"`
  // - publishable key format baru (`sb_publishable_…`)
  const formatPublishable = anonKey.startsWith('sb_publishable_')
  const klaim = klaimJwt(anonKey)
  const peran = klaim ? (klaim['role'] as string | undefined) : undefined
  const formatDikenal = formatPublishable || peran === 'anon'
  if (!formatDikenal) {
    const detail = peran ? `klaim JWT role = "${peran}"` : 'bukan JWT dan bukan sb_publishable_'
    return {
      lengkap: false,
      alasan:
        `VITE_SUPABASE_ANON_KEY bukan key sisi-klien (${detail}) — ` +
        'test security di-skip agar tidak menyentuh RLS dengan hak istimewa',
    }
  }

  return { lengkap: true, alasan: '' }
}

const pemeriksaan = periksaKonfigurasi()

export const konfigurasi: Konfigurasi = {
  url,
  anonKey,
  a: kredensialA,
  b: kredensialB,
  ...pemeriksaan,
}

// ------------------------------------------------------------
// Klien & login
// ------------------------------------------------------------

/** Klien tanpa sesi (untuk bootstrap login). */
export function klienDasar(): SupabaseClient {
  return createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

export interface AkunUji {
  client: SupabaseClient
  userId: string
  email: string
}

/**
 * Login salah satu akun uji dan mengembalikan client yang sudah
 * membawa Bearer token milik akun tersebut (pemisahan A vs B).
 */
export async function loginAkun(kredensial: Kredensial): Promise<AkunUji> {
  const client = klienDasar()
  const { data, error } = await client.auth.signInWithPassword({
    email: kredensial.email,
    password: kredensial.password,
  })
  if (error || !data.session) {
    throw new Error(
      `Login akun uji ${kredensial.email} gagal: ${error?.message ?? 'respons tanpa session'}`,
    )
  }
  return { client, userId: data.session.user.id, email: kredensial.email }
}

// ------------------------------------------------------------
// Penanda data uji (deterministik & bisa dijalankan ulang)
// ------------------------------------------------------------

/** Prefix nama untuk SEMUA data uji — dibersihkan sebelum setup. */
export const PREFIX_SESSION = 'RLS-TEST'
export const PREFIX_EXERCISE = 'rls-test'

/**
 * Hapus sisa data uji dari run sebelumnya (bila run terakhir gagal
 * sebelum cleanup). RLS membatasi penghapusan pada data milik
 * masing-masing akun, jadi pemanggilan untuk A dan B dua kali.
 */
export async function bersihkanSisaData(akun: AkunUji): Promise<void> {
  const { error: e1 } = await akun.client
    .from('workout_sessions')
    .delete()
    .like('name', `${PREFIX_SESSION}%`)
  const { error: e2 } = await akun.client
    .from('exercises')
    .delete()
    .like('name', `${PREFIX_EXERCISE}%`)
  if (e1 || e2) {
    throw new Error(
      `Pembersihan data uji gagal untuk ${akun.email}: ${e1?.message ?? ''} ${e2?.message ?? ''}`,
    )
  }
}
