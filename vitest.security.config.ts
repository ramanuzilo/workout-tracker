// ============================================================
// EVOLTRA — konfigurasi test security/RLS (TECH_SPEC.md §12.3,
// §3.1, backlog T1-18)
//
// TERPISAH dari unit test (`vitest.config.ts`) dan dijalankan lewat
// `npm run test:security`. Dijalankan terhadap Supabase lokal/Docker
// atau project test — jangan pernah project production (T1-19).
//
// Konvensi penamaan (T1-19 wajib mengikuti): file test security
// bernama `*.security.test.ts` agar tidak tercakup unit run.
// ============================================================

import { defineConfig } from 'vitest/config'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const rootDir = path.dirname(fileURLToPath(import.meta.url))

export default defineConfig({
  resolve: {
    alias: { '@': path.resolve(rootDir, 'src') },
  },
  test: {
    // Tidak butuh DOM: memakai Supabase client / SQL langsung.
    // `setupFiles` sengaja TIDAK dipakai — setup unit membersihkan
    // localStorage yang tidak ada di environment node.
    environment: 'node',
    include: ['src/**/*.security.test.ts'],
    // Belum ada test security (ditambahkan di T1-19); konfigurasi
    // tetap valid & `npm run test:security` tetap dapat dijalankan.
    passWithNoTests: true,
    // Skenario RLS menunggu jaringan Supabase lokal.
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
})
