// ============================================================
// EVOLTRA — konfigurasi unit test (TECH_SPEC.md §3.1, backlog T1-18)
//
// Terpisah dari:
// - `vite.config.ts`            → build/dev (tanpa blok `test`)
// - `vitest.security.config.ts` → test security/RLS (T1-19)
//
// Vitest memberi prioritas `vitest.config.ts` di atas `vite.config.ts`,
// jadi perubahan test HANYA di file ini.
// ============================================================

import { configDefaults, defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const rootDir = path.dirname(fileURLToPath(import.meta.url))

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: { '@': path.resolve(rootDir, 'src') },
  },
  test: {
    // Hook React (T1-11) butuh DOM; `globals` supaya auto-cleanup
    // @testing-library/react terdaftar.
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    // Test security memakai konfigurasi sendiri — jangan ikut unit run.
    exclude: [...configDefaults.exclude, '**/*.security.test.ts'],
  },
})
