// ============================================================
// EVOLTRA — Profile API (TECH_SPEC.md §13.7, backlog T5-01)
//
// Kontrak `delete_my_data()` (§13.7):
// - RPC tanpa argumen, menghapus SEMUA data workout user yang
//   sedang login: analytics_events, workout_sessions (cascade
//   child §5.3), dan custom exercise miliknya.
// - `security invoker` → RLS yang menentukan cakupan hapus; grant
//   hanya ke `authenticated` (migration 0007_delete_my_data.sql).
// - Akun (`auth.users`) TIDAK dihapus — tetap bisa login; hapus
//   baris auth.users = langkah admin (docs/OPERATIONS.md §9).
// - Error → `mapSupabaseError` (§6.7): pesan mentah Supabase tidak
//   pernah sampai ke UI; gagal = transaksi gagal = data utuh.
// ============================================================

import { supabase } from '@/lib/supabase'
import { AppError, mapSupabaseError } from '@/lib/errors'

type Klien = typeof supabase

/**
 * Panggil RPC `delete_my_data` (§13.7) atas nama user yang login.
 *
 * - Client hanya memanggil; urutan hapus & cascade dikerjakan
 *   server dalam satu fungsi (atomic — bila satu langkah gagal,
 *   seluruhnya gagal dan data tidak berubah).
 * - Setelah sukses, caller wajib `clearDraftsForUser` + `signOut`
 *   (alur UI di ProfilePage, §13.7 langkah 2).
 */
export async function deleteMyData(klien: Klien = supabase): Promise<void> {
  try {
    const { error } = await klien.rpc('delete_my_data')
    if (error) throw mapSupabaseError(error)
  } catch (err) {
    // AppError dari pemetaan di atas diteruskan apa adanya.
    if (err instanceof AppError) throw err
    // Jaringan/exception tak terduga → pemetaan ramah (§6.7).
    throw mapSupabaseError(err)
  }
}
