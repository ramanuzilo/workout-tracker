// ============================================================
// EVOLTRA — setup bersama unit test (TECH_SPEC.md §3.1, T1-18)
//
// - Auto-cleanup @testing-library/react sudah aktif lewat
//   `globals: true` di vitest.config.ts (tidak perlu di sini).
// - TIDAK memakai @testing-library/jest-dom — tidak ada di daftar
//   dependensi yang diizinkan §3.3; test memakai expect biasa.
// ============================================================

import { beforeEach } from 'vitest'

// Setiap test mulai dari penyimpanan bersih: mencegah data dari test
// sebelumnya (draft workout, tema, token sesi) bocor antar test.
beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
})
