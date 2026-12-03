import { useState, type FormEvent } from 'react'
import { ChangePasswordForm } from '@/features/change-password'
import { SecurityQuestions } from '@/features/security-questions'
import { useSession } from '@/entities/session'
import { api } from '@/shared/api'
import { errorMessage } from '@/shared/lib'
import { Button, PageHeader, Section, SectionHeader, TextInput, useToast } from '@/shared/ui'

/** Your own profile: name, password and security questions (route /settings). */
function ProfileCard() {
  const { user, refresh } = useSession()
  const toast = useToast()
  const [name, setName] = useState(user?.displayName ?? '')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const changed = name.trim() !== (user?.displayName ?? '')

  async function save(event: FormEvent) {
    event.preventDefault()
    if (!name.trim()) return setError('Enter a name.')
    setSaving(true)
    setError(null)
    try {
      await api.updateProfile(name.trim())
      await refresh()
      toast.success('Profile saved.')
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Section aria-labelledby="profile-title" className="p-4 sm:p-6">
      <SectionHeader titleId="profile-title" title="Profile" description="Your name appears in the account menu. Your username and role are set by an administrator." />
      <form onSubmit={save} noValidate className="mt-5 grid gap-4 sm:max-w-xl">
        <TextInput label="Display name" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} error={error ?? undefined} />
        <dl className="grid grid-cols-2 gap-4 text-sm">
          <div>
            <dt className="text-muted">Username</dt>
            <dd className="mt-0.5 font-semibold text-fg">{user?.username}</dd>
          </div>
          <div>
            <dt className="text-muted">Role</dt>
            <dd className="mt-0.5 font-semibold text-fg">{user?.role}</dd>
          </div>
        </dl>
        <div>
          <Button type="submit" disabled={!changed} loading={saving}>
            Save profile
          </Button>
        </div>
      </form>
    </Section>
  )
}

function PasswordCard() {
  return (
    <Section aria-labelledby="change-password-title" className="p-4 sm:p-6">
      <SectionHeader
        titleId="change-password-title"
        title="Change password"
        description="Other devices and browsers are signed out when you change it. You stay signed in here."
      />
      <div className="mt-5">
        <ChangePasswordForm />
      </div>
    </Section>
  )
}

export function SettingsPage() {
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader title="Settings" description="Your profile, password and security questions" />
      <ProfileCard />
      <PasswordCard />
      <SecurityQuestions />
    </div>
  )
}
