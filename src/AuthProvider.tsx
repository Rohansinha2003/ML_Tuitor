import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { ClerkFailed, ClerkProvider, useAuth as useClerkAuth, useClerk, useUser } from '@clerk/react'
import { setTokenSource } from './api'

export type Theme = 'light' | 'dark'

export type SafeUser = {
  id: string
  name: string
  email: string
  avatarUrl: string | null
  emailVerified: boolean
  /** How the learner signs in, such as "Email and password" or "Google". */
  signInMethod: string
  createdAt: string
}

type AuthContextValue = {
  status: 'loading' | 'guest' | 'authenticated'
  user: SafeUser | null
  /** False when VITE_CLERK_PUBLISHABLE_KEY is missing: the app runs in guest mode only. */
  configured: boolean
  /** True when Clerk is configured but could not load (blocked script, network, or a bad key). */
  unavailable: boolean
  logout: () => Promise<void>
}

const publishableKey = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY as string | undefined
const AuthContext = createContext<AuthContextValue | null>(null)
const guestOnly: AuthContextValue = { status: 'guest', user: null, configured: false, unavailable: false, logout: async () => {} }
const clerkLoadTimeoutMs = 10_000

// Clerk's prebuilt screens, dressed in the studio's own palette and type.
const palettes = {
  light: { colorPrimary: '#174c3b', colorPrimaryForeground: '#ffffff', colorBackground: '#fffefa', colorForeground: '#192a25', colorMutedForeground: '#68736c', colorMuted: '#f0f1e9', colorInput: '#f6f6f1', colorInputForeground: '#192a25', colorBorder: '#dfe3dc', colorNeutral: '#192a25', colorDanger: '#b4472f', colorSuccess: '#1c6149', colorRing: '#1c6149', colorModalBackdrop: 'rgba(25, 42, 37, .45)' },
  dark: { colorPrimary: '#4ade80', colorPrimaryForeground: '#0f1a13', colorBackground: '#1e2026', colorForeground: '#f0f2f5', colorMutedForeground: '#a0a6b2', colorMuted: '#272a33', colorInput: '#14161a', colorInputForeground: '#f0f2f5', colorBorder: '#2b2f38', colorNeutral: '#f0f2f5', colorDanger: '#fb923c', colorSuccess: '#4ade80', colorRing: '#4ade80', colorModalBackdrop: 'rgba(0, 0, 0, .6)' },
} as const

function appearanceFor(theme: Theme) {
  return {
    variables: { ...palettes[theme], fontFamily: "'DM Sans', sans-serif", fontFamilyButtons: "'DM Sans', sans-serif", borderRadius: '6px' },
    elements: {
      headerTitle: { fontFamily: "'Fraunces', serif", fontWeight: 500, fontSize: '22px' },
      cardBox: { boxShadow: 'var(--shadow)', border: '1px solid var(--line)' },
      userButtonAvatarBox: { width: '27px', height: '27px' },
    },
    options: { socialButtonsVariant: 'blockButton' as const, logoPlacement: 'none' as const },
  }
}

export function AuthProvider({ theme, children }: { theme: Theme; children: ReactNode }) {
  const navigate = useNavigate()
  if (!publishableKey) return <AuthContext.Provider value={guestOnly}>{children}</AuthContext.Provider>
  return <ClerkProvider
    publishableKey={publishableKey}
    routerPush={(to) => navigate(to)}
    routerReplace={(to) => navigate(to, { replace: true })}
    signInUrl="/login"
    signUpUrl="/signup"
    signInFallbackRedirectUrl="/overview"
    signUpFallbackRedirectUrl="/overview"
    afterSignOutUrl="/"
    appearance={appearanceFor(theme)}
  >
    <ClerkAuthBridge>{children}</ClerkAuthBridge>
  </ClerkProvider>
}

function ClerkAuthBridge({ children }: { children: ReactNode }) {
  const { isLoaded, isSignedIn, getToken } = useClerkAuth()
  const { user } = useUser()
  const clerk = useClerk()
  // If Clerk never loads, fall back to guest mode instead of blocking the studio on "loading" forever.
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (isLoaded) return
    const timer = setTimeout(() => setFailed(true), clerkLoadTimeoutMs)
    return () => clearTimeout(timer)
  }, [isLoaded])
  const unavailable = failed && !isLoaded

  // A layout effect runs before the learning provider's effects, so its first API calls already carry a token.
  useLayoutEffect(() => {
    setTokenSource(isSignedIn ? (options) => getToken(options) : null)
    return () => setTokenSource(null)
  }, [getToken, isSignedIn])

  const id = user?.id
  const email = user?.primaryEmailAddress?.emailAddress ?? ''
  const name = user?.fullName || user?.username || email.split('@')[0] || 'Learner'
  const avatarUrl = user?.hasImage ? user.imageUrl : null
  const emailVerified = user?.primaryEmailAddress?.verification?.status === 'verified'
  const providers = (user?.externalAccounts ?? []).map((account) => account.provider.replace(/^oauth_/, '')).map((name) => name.charAt(0).toUpperCase() + name.slice(1))
  const signInMethod = [...(user?.passwordEnabled ? ['Email and password'] : []), ...providers].join(', ') || 'Email code'
  const createdAt = user?.createdAt?.toISOString() ?? ''
  // Stable identity: the learning provider reloads account data whenever this object changes.
  const safeUser = useMemo<SafeUser | null>(() => id ? { id, name, email, avatarUrl, emailVerified, signInMethod, createdAt } : null, [id, name, email, avatarUrl, emailVerified, signInMethod, createdAt])
  const status = unavailable ? 'guest' : !isLoaded || (isSignedIn && !safeUser) ? 'loading' : isSignedIn ? 'authenticated' : 'guest'
  const logout = useCallback(() => clerk.signOut({ redirectUrl: '/' }), [clerk])

  const value = useMemo<AuthContextValue>(() => ({ status, user: status === 'authenticated' ? safeUser : null, configured: true, unavailable, logout }), [logout, safeUser, status, unavailable])
  return <AuthContext.Provider value={value}><ClerkFailed><ReportFailure onFailure={setFailed} /></ClerkFailed>{children}</AuthContext.Provider>
}

function ReportFailure({ onFailure }: { onFailure: (failed: boolean) => void }) {
  useEffect(() => onFailure(true), [onFailure])
  return null
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside AuthProvider')
  return context
}
