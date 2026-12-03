import { Link, useNavigate } from 'react-router'
import { LoginForm } from '@/features/auth-by-password'
import { AuthLayout } from '@/widgets/auth-layout'

export function LoginPage() {
  const navigate = useNavigate()

  return (
    <AuthLayout
      title="Sign in to Sched Matrix"
      subtitle="Enter your username and password."
      footer={
        <>
          Forgot your password?{' '}
          <Link to="/forgot-password" className="font-medium text-accent hover:underline">
            Reset it
          </Link>
        </>
      }
    >
      <LoginForm onSuccess={() => navigate('/', { replace: true })} />
    </AuthLayout>
  )
}
