import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const rootDir = path.dirname(fileURLToPath(import.meta.url))

// Build/dev ONLY. Konfigurasi test ada di `vitest.config.ts`
// (unit) dan `vitest.security.config.ts` (security/RLS) — T1-18.
export default defineConfig({
  // `base` harus sama dengan nama repository GitHub Pages (TECH_SPEC §13.3).
  base: '/workout-tracker/',
  plugins: [react()],
  resolve: {
    alias: { '@': path.resolve(rootDir, 'src') },
  },
})
