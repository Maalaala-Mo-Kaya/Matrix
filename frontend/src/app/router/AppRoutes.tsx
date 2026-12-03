import { Navigate, Route, Routes } from 'react-router'
import { DashboardPage } from '@/pages/dashboard'
import { ForgotPasswordPage } from '@/pages/forgot-password'
import { LoginPage } from '@/pages/login'
import { ConfigurationPage } from '@/pages/configuration'
import { GeneratePage } from '@/pages/generate'
import { ProblemReportsPage } from '@/pages/problem-reports'
import { ArchivesPage } from '@/pages/archives'
import { SettingsPage } from '@/pages/settings'
import { AppShell } from '@/widgets/app-shell'
import { PublicOnly, RequireAuth } from './guards'

export function AppRoutes() {
  return (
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
  )
}
