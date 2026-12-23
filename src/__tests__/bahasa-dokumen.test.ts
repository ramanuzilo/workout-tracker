// ============================================================
// EVOLTRA — uji dokumen HTML (UI_UX_SPEC.md §12.1 "Bahasa",
// backlog T4-07)
//
// jsdom tidak memuat `index.html` → impor lewat Vite `?raw`
// (pola sama dengan ThemeProvider.test anti-FOUC).
// ============================================================

import { describe, expect, it } from 'vitest'
import indexHtml from '../../index.html?raw'

describe('index.html — aksesibilitas dasar dokumen (T4-07)', () => {
  it('dokumen memakai lang="id" (UI_UX §12.1)', () => {
    expect(indexHtml).toMatch(/<html[^>]*\slang="id"/)
  })
})
