-- ============================================================
-- EVOLTRA — analytics minimal (TECH_SPEC.md §11.1, backlog T4-08)
--
-- Tabel `analytics_events` untuk KPI PRD §9.2 tanpa layanan
-- eksternal. Catatan:
-- - Nama file mengikuti nomor urut (0005 sudah dipakai
--   `0005_revoke_function_anon.sql`), bukan `0005_analytics.sql`
--   seperti tertulis di TECH_SPEC §11.1 — deviasi dicatat di
--   DEVELOPMENT_BACKLOG T4-08.
-- - Client hanya boleh INSERT/DELETE baris miliknya sendiri;
--   TIDAK ada policy SELECT (pembacaan KPI via SQL editor
--   Supabase, TECH_SPEC §11.1 catatan).
-- - Tidak ada PII di `props`.
-- ============================================================

create table public.analytics_events (
  id         bigint generated always as identity primary key,
  user_id    uuid references auth.users(id) on delete set null,
  event      text not null,
  props      jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index analytics_events_event_created_idx
  on public.analytics_events (event, created_at desc);

alter table public.analytics_events enable row level security;

-- Client hanya boleh menulis event miliknya; tidak ada policy SELECT untuk client.
create policy "analytics_insert_own"
on public.analytics_events for insert
to authenticated
with check (user_id = (select auth.uid()));

-- Diperlukan agar delete_my_data() dapat menghapus event milik user.
create policy "analytics_delete_own"
on public.analytics_events for delete
to authenticated
using (user_id = (select auth.uid()));
