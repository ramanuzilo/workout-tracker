// ============================================================
// EVOLTRA — hook useHistory (TECH_SPEC.md §8.4, backlog T3-01)
//
// - Mengembalikan `AsyncState<ListSessionsResult>` (§8.4) untuk
//   halaman History (P06) dan ringkasan Dashboard (T3-04).
// - Meneruskan `from`/`to`/`limit`/`offset` ke `listSessions`;
//   default `limit` 30 diterapkan di API (§6.6) sehingga hook tetap
//   menerima objek opsi apa adanya.
// - Dependensi fetch berupa nilai primitif (bukan objek `options`
//   yang identitasnya baru tiap render) agar tidak ada fetch ulang
//   percuma.
// - Loading/error/refetch dikelola `useAsync` — halaman menangani
//   skeleton, ErrorState + Coba lagi, dan empty state (§11.3).
// ============================================================

import {
  listSessions,
  type ListSessionsResult,
} from '@/features/history/api'
import { useAsync, type AsyncState } from '@/hooks/useAsync'

/**
 * Ambil halaman daftar sesi workout (§6.6 `listSessions`).
 *
 * @param options filter tanggal (`from`/`to`, ISO `YYYY-MM-DD`) dan
 *                pagination (`limit` default 30, `offset` default 0)
 */
export function useHistory(
  options: { from?: string; to?: string; limit?: number; offset?: number } = {},
): AsyncState<ListSessionsResult> {
  const { from, to, limit, offset } = options
  return useAsync(
    () => listSessions({ from, to, limit, offset }),
    [from, to, limit, offset],
  )
}
