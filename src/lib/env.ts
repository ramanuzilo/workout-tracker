/**
 * Validasi environment variables (TECH_SPEC §13.1, backlog T1-03).
 *
 * Hanya ada dua variabel yang boleh dipakai aplikasi:
 *   VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY
 *
 * Service-role key tidak pernah dibaca di sini — akses admin hanya lewat
 * server (TECH_SPEC §13.1).
 *
 * Pengecekan memakai akses literal terhadap nama variabel (bukan indeks
 * dinamis) agar Vite dapat menggantinya secara statis saat build.
 */

export type EnvStatus =
  | { ok: true; url: string; anonKey: string }
  | { ok: false; missing: readonly string[] }

export function checkEnv(): EnvStatus {
  const url = (import.meta.env.VITE_SUPABASE_URL ?? '').trim()
  const anonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY ?? '').trim()

  const missing: string[] = []
  if (!url) missing.push('VITE_SUPABASE_URL')
  if (!anonKey) missing.push('VITE_SUPABASE_ANON_KEY')

  if (missing.length > 0) {
    return { ok: false, missing }
  }

  return { ok: true, url, anonKey }
}
