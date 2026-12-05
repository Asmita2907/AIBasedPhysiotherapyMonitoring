import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { backend, type Profile, type RegistrationDetails, type Role } from '../data'

interface AuthState {
  profile: Profile | null
  loading: boolean
  refresh: () => Promise<Profile | null>
  signIn: (email: string, password: string) => Promise<Profile | null>
  signUp: (
    email: string,
    password: string,
    fullName: string,
    role: Role,
    details?: RegistrationDetails
  ) => Promise<{ needsConfirmation: boolean; profile?: Profile | null }>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthState>({
  profile: null,
  loading: true,
  refresh: async () => null,
  signIn: async () => null,
  signUp: async () => ({ needsConfirmation: false }),
  signOut: async () => {},
})

export function AuthProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)

  const refresh = useCallback(async () => {
    try {
      const next = await backend.getCurrentProfile()
      setProfile(next)
      return next
    } catch (err) {
      console.error('Failed to get current profile:', err)
      setProfile(null)
      return null
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    refresh()
    return backend.onAuthChange(() => {
      refresh()
    })
  }, [refresh])

  const signIn = useCallback(
    async (email: string, password: string) => {
      await backend.signIn(email, password)
      const next = await refresh()
      return next
    },
    [refresh]
  )

  const signUp = useCallback(
    async (email: string, password: string, fullName: string, role: Role, details?: RegistrationDetails) => {
      const result = await backend.signUp(email, password, fullName, role, details)
      let next: Profile | null = null
      if (!result.needsConfirmation) {
        next = await refresh()
      }
      return { ...result, profile: next }
    },
    [refresh]
  )

  const signOut = useCallback(async () => {
    await backend.signOut()
    setProfile(null)
  }, [])

  return (
    <AuthContext.Provider value={{ profile, loading, refresh, signIn, signUp, signOut }}>
      {children}
    </AuthContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => useContext(AuthContext)

