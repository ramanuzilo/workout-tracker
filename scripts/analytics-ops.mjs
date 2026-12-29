// ============================================================
// EVOLTRA — laporan & retensi analytics_events (T5-09)
//
// Retensi: 90 hari (keputusan developer, 29 Des 2026 — TECH_SPEC
// §15.2). Default = LAPORAN (read-only). Penghapusan hanya dengan
// `--prune --yes` (tanpa `--yes` → dry-run).
//
// Pemakaian:
//   EVOLTRA_SUPABASE_URL=... EVOLTRA_SERVICE_ROLE_KEY=... \
//     node scripts/analytics-ops.mjs            # laporan
//     node scripts/analytics-ops.mjs --prune            # dry-run
//     node scripts/analytics-ops.mjs --prune --yes      # eksekusi
// ============================================================

const url = process.env.EVOLTRA_SUPABASE_URL
const key = process.env.EVOLTRA_SERVICE_ROLE_KEY
const mode = process.argv.includes('--prune')
const eksekusi = process.argv.includes('--yes')

if (!url || !key) {
  console.error('Env wajib: EVOLTRA_SUPABASE_URL, EVOLTRA_SERVICE_ROLE_KEY')
  process.exit(1)
}

const H = { apikey: key, Authorization: `Bearer ${key}` }

/** Jumlah baris via header content-range (PostgREST tanpa agregat). */
async function hitung(query) {
  const res = await fetch(`${url}/rest/v1/${query}`, {
    headers: { ...H, Prefer: 'count=exact' },
    method: 'HEAD',
  })
  const cr = res.headers.get('content-range')
  return cr ? Number(cr.split('/')[1]) : NaN
}

const RETENSI_HARI = 90
const batas = new Date(Date.now() - RETENSI_HARI * 864e5).toISOString()

const total = await hitung('analytics_events?select=id')
const kedaluwarsa = await hitung(`analytics_events?select=id&created_at=lt.${batas}`)
const tanpaUser = await hitung('analytics_events?select=id&user_id=is.null')

const JENIS = [
  'sign_up', 'workout_started', 'exercise_added', 'exercise_created',
  'exercise_updated', 'exercise_deleted', 'set_logged', 'workout_saved',
  'progress_viewed',
]
console.log(`analytics_events: ${total} total | > ${RETENSI_HARI} hari: ${kedaluwarsa} | tanpa user: ${tanpaUser}`)
for (const e of JENIS) {
  const n = await hitung(`analytics_events?event=eq.${e}&select=id`)
  if (n > 0) console.log(`  ${e}: ${n}`)
}

if (!mode) {
  console.log('Mode laporan (tambah --prune untuk retensi).')
  process.exit(0)
}

if (kedaluwarsa === 0) {
  console.log('Tidak ada event melewati retensi — tidak ada yang dihapus.')
  process.exit(0)
}
if (!eksekusi) {
  console.log(`DRY-RUN: akan menghapus ${kedaluwarsa} event > ${RETENSI_HARI} hari. Ulangi dengan --yes untuk eksekusi.`)
  process.exit(0)
}

const res = await fetch(`${url}/rest/v1/analytics_events?created_at=lt.${batas}`, {
  headers: H,
  method: 'DELETE',
})
if (!res.ok) {
  console.error(`Gagal hapus: HTTP ${res.status} ${(await res.text()).slice(0, 200)}`)
  process.exit(1)
}
console.log(`Terhapus: ${kedaluwarsa} event (retensi ${RETENSI_HARI} hari).`)
