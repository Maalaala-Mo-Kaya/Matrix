import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router'
import { Skeleton } from '@/shared/ui'
import { AppShell } from '@/widgets/app-shell'
import { PublicOnly, RequireAuth } from './guards'

const DashboardPage = lazy(() => import('@/pages/dashboard').then((m) => ({ default: m.DashboardPage })))
const ForgotPasswordPage = lazy(() => import('@/pages/forgot-password').then((m) => ({ default: m.ForgotPasswordPage })))
const LoginPage = lazy(() => import('@/pages/login').then((m) => ({ default: m.LoginPage })))
const ConfigurationPage = lazy(() => import('@/pages/configuration').then((m) => ({ default: m.ConfigurationPage })))
const GeneratePage = lazy(() => import('@/pages/generate').then((m) => ({ default: m.GeneratePage })))
const ProblemReportsPage = lazy(() => import('@/pages/problem-reports').then((m) => ({ default: m.ProblemReportsPage })))
const ArchivesPage = lazy(() => import('@/pages/archives').then((m) => ({ default: m.ArchivesPage })))
const SettingsPage = lazy(() => import('@/pages/settings').then((m) => ({ default: m.SettingsPage })))

function RouteFallback() {
  return (
    <div className="mx-auto max-w-7xl space-y-4 p-6" aria-busy="true">
      <Skeleton className="h-20" />
      <Skeleton className="h-80" />
    </div>
  )
}

export function AppRoutes() {
  return (
    <Suspense fallback={<RouteFallback />}>
      <Routes>
        <Route element={<PublicOnly />}>
          <Route path="/login" element={<LoginPage />} />
        </Route>
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route element={<RequireAuth />}>
          <Route element={<AppShell />}>
            <Route path="/" element={<DashboardPage />} />
            <Route path="/configuration" element={<ConfigurationPage />} />
            <Route path="/generate" element={<GeneratePage />} />
            <Route path="/problems" element={<ProblemReportsPage />} />
            <Route path="/archives" element={<ArchivesPage />} />
            <Route path="/settings" element={<SettingsPage />} />
          </Route>
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  )
}
