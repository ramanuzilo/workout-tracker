// ============================================================
// EVOLTRA — PostgREST TIRUAN in-memory (test helper)
//
// Meniru semantik query yang dipakai `listSessions`/`countSessions`
// (TECH_SPEC.md §6.6): filter `gte`/`lte` pada kolom date (string
// ISO), sort multi-kunci (`workout_date desc`, `created_at desc`),
// `range(a, b)` inklusif, dan `select(..., {count:'exact', head:true})`
// untuk hitungan. Deterministik — pemanggil menyediakan seed dengan
// tanggal & created_at eksplisit (tanpa jam/tanggal acak).
//
// Dipakai oleh: `__tests__/history-pagination.test.ts` (T3-01/T3-03),
// `__tests__/dashboard-summary.test.ts` (T3-04).
// ============================================================

export interface SesiSeed {
  id: string
  name: string
  workout_date: string
  created_at: string
  workout_exercises: { workout_sets: { reps: number; weight: number }[] }[]
}

interface Kueri {
  filters: { col: keyof SesiSeed; op: 'gte' | 'lte'; v: string }[]
  orders: { col: keyof SesiSeed; asc: boolean }[]
  range: [number, number] | null
  /** Opsi `select(..., {count, head})` — untuk `countSessions`. */
  head: { count?: string; head?: boolean } | null
}

/**
 * Client tiruan: `from().select().order().order().range()[.gte/.lte]`
 * + `await` (thenable), atau `select(..., {head:true})` → `{count}`.
 */
export function klienPostgrestTiruan(rows: SesiSeed[]) {
  return {
    from: (_tabel: string) => {
      const q: Kueri = { filters: [], orders: [], range: null, head: null }
      const b = {
        select: (_s: string, opts?: { count?: string; head?: boolean }) => {
          q.head = opts ?? null
          return b
        },
        order: (col: keyof SesiSeed, opts?: { ascending?: boolean }) => {
          q.orders.push({ col, asc: opts?.ascending !== false })
          return b
        },
        range: (a: number, z: number) => {
          q.range = [a, z]
          return b
        },
        gte: (col: keyof SesiSeed, v: string) => {
          q.filters.push({ col, op: 'gte', v })
          return b
        },
        lte: (col: keyof SesiSeed, v: string) => {
          q.filters.push({ col, op: 'lte', v })
          return b
        },
        // Sengaja TANPA `eq`: bila ada kode yang menambah filter
        // client `user_id` (melanggar RLS §6.2), test gagal dengan
        // TypeError — bukan lolos diam-diam.
        then: (
          onOk: (v: { data: SesiSeed[] | null; error: null; count?: number }) => unknown,
          onErr?: (e: unknown) => unknown,
        ) => {
          let out = rows.filter((r) =>
            q.filters.every((f) =>
              f.op === 'gte' ? (r[f.col] as string) >= f.v : (r[f.col] as string) <= f.v,
            ),
          )
          // `head: true` → hanya count yang dikirim (tanpa baris data)
          if (q.head?.head) {
            return Promise.resolve({ data: null, error: null, count: out.length }).then(
              onOk,
              onErr,
            )
          }
          out = [...out].sort((a, b2) => {
            for (const o of q.orders) {
              const av = a[o.col] as string
              const bv = b2[o.col] as string
              if (av === bv) continue
              const cmp = av < bv ? -1 : 1
              return o.asc ? cmp : -cmp
            }
            return 0
          })
          if (q.range) out = out.slice(q.range[0], q.range[1] + 1)
          return Promise.resolve({ data: out, error: null }).then(onOk, onErr)
        },
      }
      return b
    },
  }
}
