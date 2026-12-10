// ============================================================
// EVOLTRA — fixture dasar unit test (TECH_SPEC.md §3.1, T1-18)
//
// Data yang dipakai lintas file test. Tambahkan di sini bila sebuah
// bentuk data mulai diulang di beberapa file test.
// ============================================================

/** Session Supabase minimal untuk uji AuthProvider/route privat. */
export const SESI = {
  access_token: 'token-uji',
  user: { id: 'u1', email: 'budi@contoh.com' },
}
