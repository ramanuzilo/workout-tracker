import { createClient } from '@supabase/supabase-js'
import type { Database } from '@/types/database'
import { checkEnv } from '@/lib/env'

/**
 * Client Supabase (TECH_SPEC §6.1).
 *
 * `flowType: 'pkce'` wajib untuk HashRouter: callback menaruh `?code=...`
 * pada query string sehingga tidak bertabrakan dengan route `#/...`
 * (TECH_SPEC §2.3, §6.1 catatan).
 *
 * Env divalidasi lebih dulu oleh `src/main.tsx` sebelum modul ini dimuat,
 * sehingga pengguna melihat pesan konfigurasi yang jelas, bukan layar putih.
 * `throw` di bawah adalah jaring pengaman terakhir bila modul ini dipakai
 * langsung tanpa melewati pemeriksaan tersebut.
 */
const env = checkEnv()

if (!env.ok) {
  throw new Error(
    `Konfigurasi environment belum lengkap. Variabel hilang: ${env.missing.join(', ')}. ` +
      'Salin .env.example menjadi .env.local lalu isi nilainya.',
  )
}

// Generic <Database> (TECH_SPEC §6.1) memakai hasil generate T1-09,
// sehingga string `select` divalidasi compiler dan hasil query ter-tipe.
export const supabase = createClient<Database>(env.url, env.anonKey, {
  auth: {
    flowType: 'pkce',
    detectSessionInUrl: true,
    persistSession: true,
    autoRefreshToken: true,
  },
})
