/// <reference types="vite/client" />

/**
 * Environment variables yang dipakai aplikasi (TECH_SPEC §13.1).
 *
 * Hanya dua variabel `VITE_*` yang boleh masuk bundle. Keduanya dideklarasikan
 * opsional agar pengecekan runtime di `src/lib/env.ts` tetap bermakna bagi
 * TypeScript — Vite mengganti nilainya secara statis saat build.
 */
interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string
  readonly VITE_SUPABASE_ANON_KEY?: string
}
