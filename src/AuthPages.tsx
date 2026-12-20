import type { ReactNode } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { SignIn, SignUp, UserProfile } from '@clerk/react'
import { ArrowRight, LoaderCircle } from 'lucide-react'
import { PageIntro } from './pages'
import { useAuth } from './AuthProvider'

function AuthShell({ eyebrow, title, description, children }: { eyebrow: string; title: string; description: string; children: ReactNode }) {
  return <div className="page-content auth-page"><PageIntro eyebrow={eyebrow} title={title} description={description} /><div className="auth-clerk">{children}</div></div>
}

function AuthUnavailable({ temporary }: { temporary: boolean }) {
  return <section className="auth-panel auth-unavailable">
    <h2>{temporary ? 'Sign-in couldn’t load right now.' : 'Accounts aren’t switched on yet.'}</h2>
    <p>{temporary ? 'Check your connection or any content blocker, then refresh. Meanwhile everything in the studio works as a guest, and your progress is saved on this device.' : 'Everything in the studio works without an account. Your progress, bookmarks, and notes are saved on this device.'}</p>
    <Link to="/overview" className="button button-dark">Continue as a guest <ArrowRight size={15} /></Link>
  </section>
}

const loading = <div className="auth-loading" role="status"><LoaderCircle size={18} className="auth-spinner" /> Loading…</div>

export function LoginPage() {
  const { configured, unavailable } = useAuth()
  return <AuthShell eyebrow="WELCOME BACK" title="Sign in to your learning space." description="Your lessons, notes, and progress stay with your account across devices.">
    {configured && !unavailable ? <SignIn routing="path" path="/login" signUpUrl="/signup" fallback={loading} /> : <AuthUnavailable temporary={unavailable} />}
  </AuthShell>
}

export function SignupPage() {
  const { configured, unavailable } = useAuth()
  return <AuthShell eyebrow="START LEARNING" title="Make this space yours." description="Create an account to keep your progress, bookmarks, and notes across devices.">
    {configured && !unavailable ? <SignUp routing="path" path="/signup" signInUrl="/login" fallback={loading} /> : <AuthUnavailable temporary={unavailable} />}
  </AuthShell>
}

export function ProtectedRoute({ children }: { children: ReactNode }) {
  const auth = useAuth()
  const location = useLocation()
  if (auth.status === 'loading') return <div className="page-content auth-loading" role="status"><LoaderCircle size={18} className="auth-spinner" /> Restoring your session…</div>
  if (auth.status !== 'authenticated') return <Navigate to={`/login?redirect_url=${encodeURIComponent(location.pathname + location.search)}`} replace />
  return children
}

export function ProfilePage() {
  const { user, logout } = useAuth()
  if (!user) return null
  return <div className="page-content"><PageIntro eyebrow="YOUR ACCOUNT" title="Profile and security." description="Your account details and password controls." /><section className="auth-panel profile-panel"><dl><div><dt>Name</dt><dd>{user.name}</dd></div><div><dt>Email</dt><dd>{user.email}</dd></div><div><dt>Email status</dt><dd>{user.emailVerified ? 'Verified' : 'Not verified'}</dd></div><div><dt>Sign-in</dt><dd>{user.signInMethod}</dd></div><div><dt>Member since</dt><dd>{user.createdAt ? new Date(user.createdAt).toLocaleDateString() : '—'}</dd></div></dl><button className="profile-logout" type="button" onClick={() => void logout()}>Sign out</button></section>
    {/* Clerk's account manager: name, email addresses, password, connected accounts, and active devices. */}
    <div className="profile-clerk"><UserProfile routing="path" path="/profile" fallback={loading} /></div>
  </div>
}
