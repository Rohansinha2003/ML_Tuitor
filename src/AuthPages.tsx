import type { ReactNode } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { SignIn, SignUp, UserProfile } from '@clerk/react'
import { ArrowRight, Cloud, LoaderCircle, LogOut } from 'lucide-react'
import { PageIntro } from './pages'
import { useAuth } from './AuthProvider'
import { useLearning } from './state'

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
  return <AuthShell eyebrow="WELCOME BACK" title="Sign in to your learning space." description="Your lessons, notes, and progress follow you to every device.">
    {configured && !unavailable ? <SignIn routing="path" path="/login" signUpUrl="/signup" fallback={loading} /> : <AuthUnavailable temporary={unavailable} />}
  </AuthShell>
}

export function SignupPage() {
  const { configured, unavailable } = useAuth()
  return <AuthShell eyebrow="START LEARNING" title="Make this space yours." description="A free account keeps your progress, bookmarks, and notes in sync. Anything you did as a guest comes with you.">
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
  const { syncStatus, state } = useLearning()
  if (!user) return null
  const syncLabel = syncStatus === 'synced' ? 'Progress synced' : syncStatus === 'error' ? 'Sync problem — refresh to retry' : 'Syncing your progress…'
  return <div className="page-content profile-page">
    <PageIntro eyebrow="YOUR ACCOUNT" title="Profile and security." description="Manage your name, email addresses, connected accounts, password, and active devices." />
    <section className="profile-summary">
      <div className="profile-summary-who">
        {user.avatarUrl ? <img src={user.avatarUrl} alt="" className="profile-summary-avatar" /> : <span className="profile-summary-avatar">{user.name.slice(0, 1).toUpperCase()}</span>}
        <div><b>{user.name}</b><small>{user.email}</small></div>
      </div>
      <div className="profile-summary-stats">
        <span><b>{state.completed.length}</b> lessons done</span>
        <span><b>{state.bookmarks.length}</b> saved</span>
        <span className={`profile-sync profile-sync-${syncStatus}`}><Cloud size={14} /> {syncLabel}</span>
      </div>
      <button className="profile-logout" type="button" onClick={() => void logout()}><LogOut size={14} /> Sign out</button>
    </section>
    <div className="profile-clerk"><UserProfile routing="path" path="/profile" fallback={loading} /></div>
  </div>
}
