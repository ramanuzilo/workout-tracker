// ============================================================
// EVOLTRA — backup data production (T5-09, OPERATIONS §4)
//
// Export seluruh tabel data + daftar user sebagai JSON ke
// direktori tujuan (di LUAR repository — data pribadi user).
//
// Pemakaian:
//   EVOLTRA_SUPABASE_URL=... EVOLTRA_SERVICE_ROLE_KEY=... \
//     node scripts/backup.mjs /path/ke/backup
//
// Kunci service-role TIDAK boleh tersimpan di repo (OPERATIONS §8);
// sediakan lewat environment variable saat menjalankan.
// Tanpa dependency eksternal (node:fs + fetch bawaan).
// ============================================================
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const url = process.env.EVOLTRA_SUPABASE_URL
const key = process.env.EVOLTRA_SERVICE_ROLE_KEY
const tujuan = process.argv[2]

if (!url || !key) {
  console.error('Env wajib: EVOLTRA_SUPABASE_URL, EVOLTRA_SERVICE_ROLE_KEY')
  process.exit(1)
}
if (!tujuan) {
  console.error('Argumen wajib: direktori tujuan (di luar repo), mis. ~/evoltra-backups/2026-12-29')
  process.exit(1)
}

const H = { apikey: key, Authorization: `Bearer ${key}` }
const PAGE = 1000 // batas default PostgREST per request

/** Ambil semua baris satu tabel (pagination range). */
async function ambilSemua(tabel) {
  const semua = []
  for (let offset = 0; ; offset += PAGE) {
    const res = await fetch(
      `${url}/rest/v1/${tabel}?select=*&order=id.asc`,
      { headers: { ...H, Range: `${offset}-${offset + PAGE - 1}` } },
    )
    if (!res.ok) throw new Error(`${tabel}: HTTP ${res.status} ${(await res.text()).slice(0, 200)}`)
    const baris = await res.json()
    semua.push(...baris)
    if (baris.length < PAGE) break
  }
  return semua
}

/** Daftar user (Admin API) — tanpa field sensitif berlebih. */
async function ambilUsers() {
  const res = await fetch(`${url}/auth/v1/admin/users?page=1&per_page=200`, { headers: H })
  if (!res.ok) throw new Error(`admin/users: HTTP ${res.status}`)
  const d = await res.json()
  return (d.users ?? []).map((u) => ({
    id: u.id,
    email: u.email,
    created_at: u.created_at,
    confirmed_at: u.confirmed_at ?? null,
    last_sign_in_at: u.last_sign_in_at ?? null,
  }))
}

const TABEL = [
  'workout_sessions',
  'workout_exercises',
  'workout_sets',
  'exercises',
  'analytics_events',
]

await mkdir(tujuan, { recursive: true })
const ringkasan = { dibuat_pada: new Date().toISOString(), tabel: {} }

for (const t of TABEL) {
  const baris = await ambilSemua(t)
  await writeFile(join(tujuan, `${t}.json`), JSON.stringify(baris, null, 2))
  ringkasan.tabel[t] = baris.length
  console.log(`${t}: ${baris.length} baris`)
}

const users = await ambilUsers()
await writeFile(join(tujuan, 'auth-users.json'), JSON.stringify(users, null, 2))
ringkasan.tabel['auth-users'] = users.length
console.log(`auth-users: ${users.length} user`)

await writeFile(join(tujuan, 'ringkasan.json'), JSON.stringify(ringkasan, null, 2))
console.log(`Backup selesai → ${tujuan}`)
console.log('⚠ Simpan di lokasi pribadi; JANGAN pernah commit ke repository.')
