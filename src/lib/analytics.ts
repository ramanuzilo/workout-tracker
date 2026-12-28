// ============================================================
// EVOLTRA — analytics minimal (TECH_SPEC.md §11, backlog T4-08)
//
// Abstraksi minimal tanpa third-party: event disimpan ke tabel
// `analytics_events` (migrasi 0006) agar KPI PRD §9.2 dapat
// diukur tanpa layanan eksternal.
//
// Aturan §11.2:
// - Fire-and-forget: pemanggil memakai `void track(...)` TANPA
//   await pada alur save — analytics tidak memblokir UX.
// - Tanpa session → skip (sebelum session aktif `auth.uid()`
//   belum tersedia; `sign_up` dicatat setelah session muncul).
// - Kegagalan insert hanya `console.error` — TIDAK pernah
//   melempar dan tidak boleh menggagalkan alur inti (PRD §9.3).
// - Tanpa PII di `props`: hanya nilai agregat/tipe (category,
//   trackingType, jumlah), bukan email/nama/catatan/beban.
// ============================================================

import { supabase } from '@/lib/supabase'
import type { Json } from '@/types/database'

export type AnalyticsEvent =
  | 'sign_up'
  | 'workout_started'
  | 'exercise_added'
  | 'exercise_created'
  | 'exercise_updated'
  | 'exercise_deleted'
  | 'set_logged'
  | 'workout_saved'
  | 'progress_viewed'

export async function track(
  event: AnalyticsEvent,
  props?: Record<string, unknown>,
): Promise<void> {
  if (import.meta.env.DEV) {
    console.debug('[analytics]', event, props)
  }

  // try/catch penuh: pemanggil memakai `void track(...)` tanpa
  // catch, sehingga rejection apa pun (mis. getSession saat jaringan
  // putus) akan jadi unhandled rejection. Analytics tidak boleh
  // menggagalkan/mengotori alur inti (PRD §9.3).
  try {
    const { data } = await supabase.auth.getSession()
    if (!data.session) return

    const { error } = await supabase.from('analytics_events').insert({
      user_id: data.session.user.id,
      event,
      // Kontrak §11.2 `Record<string, unknown>`; nilai dari caller
      // selalu skalar (string/number/boolean) sehingga aman sebagai Json.
      // `NonNullable<Json>` mengikuti tipe generate terbaru (kolom
      // `not null` — regen T5-01 setelah migration 0007).
      props: (props ?? {}) as NonNullable<Json>,
    })

    if (error) console.error('[analytics]', error)
  } catch (err) {
    console.error('[analytics]', err)
  }
}
