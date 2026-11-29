import { useEffect } from 'react'
import { useSession } from '@/entities/session'
import { useTheme } from '@/entities/theme'

/**
 * Bridges two entities that may not import each other: once a session is known,
 * the theme saved with the account wins over the local one.
 */
export function SessionThemeSync() {
  const { authenticated, savedTheme } = useSession()
  const { setPreference } = useTheme()

  useEffect(() => {
    if (authenticated && savedTheme) setPreference(savedTheme)
  }, [authenticated, savedTheme, setPreference])

  return null
}
