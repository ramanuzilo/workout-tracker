// ============================================================
// EVOLTRA — App: router + providers (TECH_SPEC.md §8.1)
//
// Struktur route mengikuti route map §8.1 persis:
// - `HashRouter` (GitHub Pages + env static, §2.3) — hash dipakai
//   untuk route sehingga refresh tidak menghasilkan 404 server
// - `/login` publik (AuthPage sudah redirect bila sudah login)
// - semua route privat di dalam <ProtectedRoute>
// - AppLayout = parent pathless untuk halaman app shell
// - editor (`workout/new`, `workout/:id/edit`) di LUAR AppLayout —
//   mode fokus tanpa bottom nav/top nav (UI_UX D3/D8, §8.1)
// - `*` → NotFoundPage, publik, di luar ProtectedRoute
//
// Providers: ThemeProvider (outermost — terapkan tema sebelum UI apa
// pun; anti-FOUC awal di index.html) → ToastProvider (di luar router,
// dipakai AuthPage dan halaman lain) → HashRouter → AuthProvider →
// Routes.
// ============================================================

import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import { lazy, Suspense } from 'react'
import { ThemeProvider } from '@/components/layout/ThemeProvider'
import { ToastProvider } from '@/components/ui/Toast'
import { AuthProvider } from '@/hooks/useAuth'
import { ProtectedRoute } from '@/components/ProtectedRoute'
import { AppLayout } from '@/components/layout/AppLayout'
import { NotFoundPage } from '@/components/NotFoundPage'
import { AuthPage } from '@/features/auth/AuthPage'
import { DashboardPage } from '@/features/dashboard/DashboardPage'
import { HistoryPage } from '@/features/history/HistoryPage'
import { ProgressFallback } from '@/features/progress/ProgressFallback'
import { ProfilePage } from '@/features/profile/ProfilePage'
import { ExerciseListPage } from '@/features/exercises/ExerciseListPage'
import { WorkoutEditorPage } from '@/features/workouts/WorkoutEditorPage'
import { SessionDetailPage } from '@/features/workouts/SessionDetailPage'

// Route Progress di-lazy-load (TECH_SPEC §8.2, §10.1): halaman ini
// satu-satunya pemakai Recharts, jadi chunk-nya tidak ikut bundle
// awal (guideline initial JS ≤ ~200 KB gzip, §10).
const ProgressPage = lazy(() => import('@/features/progress/ProgressPage'))

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <HashRouter>
          <AuthProvider>
            <Routes>
              <Route path="/login" element={<AuthPage />} />

              <Route element={<ProtectedRoute />}>
                <Route element={<AppLayout />}>
                  <Route index element={<DashboardPage />} />
                  <Route path="workout" element={<Navigate to="/workout/new" replace />} />
                  <Route path="workout/:id" element={<SessionDetailPage />} />
                  <Route path="history" element={<HistoryPage />} />
                  <Route
                    path="progress"
                    element={
                      <Suspense fallback={<ProgressFallback />}>
                        <ProgressPage />
                      </Suspense>
                    }
                  />
                  <Route path="exercises" element={<ExerciseListPage />} />
                  <Route path="profile" element={<ProfilePage />} />
                </Route>

                {/* Editor mode fokus (UI_UX D3/D8): di LUAR AppLayout.
                    `key` per mode: ganti create ↔ edit harus remount
                    agar state reducer diinisialisasi ulang (T2-10). */}
                <Route path="workout/new" element={<WorkoutEditorPage key="create" />} />
                <Route path="workout/:id/edit" element={<WorkoutEditorPage key="edit" />} />
              </Route>

              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </AuthProvider>
        </HashRouter>
      </ToastProvider>
    </ThemeProvider>
  )
}
