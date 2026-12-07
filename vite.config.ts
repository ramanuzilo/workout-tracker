import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const rootDir = path.dirname(fileURLToPath(import.meta.url))

// `base` harus sama dengan nama repository GitHub Pages (TECH_SPEC §13.3).
export default defineConfig({
  base: '/workout-tracker/',
  plugins: [react()],
  resolve: {
    alias: { '@': path.resolve(rootDir, 'src') },
  },
})
