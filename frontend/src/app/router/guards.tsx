import { Navigate, Outlet } from 'react-router'
import { useSession } from '@/entities/session'

/** Logged-in only; otherwise redirect to /login. */
export function RequireAuth() {
  const { authenticated } = useSession()
  return authenticated ? <Outlet /> : <Navigate to="/login" replace />
}

/** Public pages that make no sense once logged in (Login) redirect to /. */
export function PublicOnly() {
  const { authenticated } = useSession()
  return authenticated ? <Navigate to="/" replace /> : <Outlet />
}
