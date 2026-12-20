import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { BrowserRouter, Link, Navigate, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { UserButton } from '@clerk/react'
import { ArrowRight, BookOpen, Command, LoaderCircle, Compass, FlaskConical, GraduationCap, Layers3, Menu, Moon, Search, Sun, X, Code2, Sparkles } from 'lucide-react'
import { lessons, lessonSearchText } from './content/lessons'
import { LearningProvider, useLearning } from './state'
import { AuthProvider, useAuth, type Theme } from './AuthProvider'
import { LandingPage } from './LandingPage'

const loadPages = () => import('./pages')
const loadAuthPages = () => import('./AuthPages')
const Dashboard = lazy(() => loadPages().then((page) => ({ default: page.Dashboard })))
const Curriculum = lazy(() => loadPages().then((page) => ({ default: page.Curriculum })))
const LessonPage = lazy(() => loadPages().then((page) => ({ default: page.LessonPage })))
const SearchPage = lazy(() => loadPages().then((page) => ({ default: page.SearchPage })))
const ProjectsPage = lazy(() => loadPages().then((page) => ({ default: page.ProjectsPage })))
const ProjectDetailPage = lazy(() => loadPages().then((page) => ({ default: page.ProjectDetailPage })))
const InterviewPage = lazy(() => loadPages().then((page) => ({ default: page.InterviewPage })))
const RevisionPage = lazy(() => loadPages().then((page) => ({ default: page.RevisionPage })))
const NotFoundPage = lazy(() => loadPages().then((page) => ({ default: () => <page.NotFoundPage /> })))
const PlaygroundLab = lazy(() => import('./PlaygroundLab').then((page) => ({ default: page.PlaygroundLab })))
const LoginPage = lazy(() => loadAuthPages().then((page) => ({ default: page.LoginPage })))
const SignupPage = lazy(() => loadAuthPages().then((page) => ({ default: page.SignupPage })))
const ProfilePage = lazy(() => loadAuthPages().then((page) => ({ default: page.ProfilePage })))
const ProtectedRoute = lazy(() => loadAuthPages().then((page) => ({ default: page.ProtectedRoute })))

function initialTheme(): Theme {
  const saved = localStorage.getItem('deepnova-theme') ?? localStorage.getItem('mlverse-theme')
  if (saved === 'dark' || saved === 'light') return saved
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

function App() {
  const [theme, setTheme] = useState<Theme>(initialTheme)
  return <BrowserRouter><AuthProvider theme={theme}><LearningProvider><AppFrame theme={theme} setTheme={setTheme} /></LearningProvider></AuthProvider></BrowserRouter>
}

function AppFrame({ theme, setTheme }: { theme: Theme; setTheme: (theme: Theme) => void }) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const auth = useAuth()
  const learning = useLearning()
  const location = useLocation()
  const navigate = useNavigate()
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    localStorage.setItem('deepnova-theme', theme)
  }, [theme])
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); setSearchOpen((open) => !open) }
      if (event.key === 'Escape') setSearchOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  useEffect(() => { setMenuOpen(false); window.scrollTo({ top: 0 }) }, [location.pathname])
  const openLesson = (slug: string) => { navigate(`/lesson/${slug}`); setSearchOpen(false) }

  if (location.pathname === '/') {
    return <LandingPage theme={theme} setTheme={setTheme} />
  }

  return <div className="app-frame">
    <aside className={`sidebar ${menuOpen ? 'sidebar-open' : ''}`}>
      <Link to="/" className="brand"><span className="brand-mark"><Layers3 size={18} /></span><span className="brand-name">deep<span>nova</span></span><span className="brand-edition">FIELD NOTES 01</span></Link>
      <button className="workspace-switch" onClick={() => setSearchOpen(true)}><span className="workspace-avatar">D</span><span><b>My learning</b><small>Personal workspace</small></span><span className="workspace-caret">⌄</span></button>
      <div className="nav-label">LEARN</div>
      <nav className="primary-nav" aria-label="Main navigation">
        <SidebarLink to="/overview" icon={<Compass size={17} />} label="Overview" />
        <SidebarLink to="/curriculum" icon={<BookOpen size={17} />} label="Curriculum" />
        <SidebarLink to="/playground" icon={<FlaskConical size={17} />} label="Playground" />
        <SidebarLink to="/projects" icon={<Code2 size={17} />} label="Projects" />
        <SidebarLink to="/interviews" icon={<GraduationCap size={17} />} label="Interview prep" />
        <SidebarLink to="/revision" icon={<Sparkles size={17} />} label="Revision" />
      </nav>
      <div className="nav-label course-label">YOUR COURSE <Link to="/curriculum" aria-label="Browse all courses"><ArrowRight size={13} /></Link></div>
      <div className="course-links">{lessons.slice(0, 4).map((lesson, index) => <Link to={`/lesson/${lesson.slug}`} className="course-link" key={lesson.slug}><span className={`course-dot dot-${index + 1}`} /><span className="course-title">{lesson.title}</span><span className="course-count">{lesson.number}</span></Link>)}</div>
      <div className="sidebar-spacer" />
      <div className="sidebar-footnote"><span>✳</span> Built for curious minds.</div>
      <div className="sidebar-profile"><Link to={auth.user ? '/profile' : '/login'} className="sidebar-profile-link"><Avatar user={auth.user} className="profile-avatar" /><span><b>{auth.user?.name ?? 'Guest learner'}</b><small>{auth.status === 'loading' ? 'Restoring session…' : auth.user ? (learning.syncStatus === 'error' ? 'Sync problem' : learning.syncStatus === 'synced' ? 'Synced to your account' : 'Syncing…') : auth.configured && !auth.unavailable ? 'Sign in to sync' : 'Saved on this device'}</small></span></Link><button aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'} onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>{theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}</button></div>
    </aside>
    {menuOpen && <button className="sidebar-scrim" aria-label="Close navigation" onClick={() => setMenuOpen(false)} />}
    <main className="main-shell">
      <header className="topbar"><button className="mobile-menu icon-button" aria-label="Open navigation" onClick={() => setMenuOpen(true)}><Menu size={19} /></button><div className="breadcrumbs"><span>DEEPNOVA</span><span>/</span><b>LEARNING STUDIO</b></div><button className="global-search" onClick={() => setSearchOpen(true)}><Search size={16} /><span>Search lessons, ideas...</span><kbd><Command size={11} /> K</kbd></button><button className="top-theme icon-button" aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'} onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>{theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}</button><AccountControl /></header>
      {learning.error && <div className="sync-notice" role="alert"><span>{learning.error}</span><button type="button" aria-label="Dismiss message" onClick={learning.clearError}><X size={14} /></button></div>}
      <Suspense fallback={<div className="page-content auth-loading" role="status">Loading…</div>}><Routes><Route path="/overview" element={<Dashboard />} /><Route path="/curriculum" element={<Curriculum />} /><Route path="/lesson/:slug" element={<LessonPage />} /><Route path="/playground" element={<PlaygroundLab />} /><Route path="/search" element={<SearchPage />} /><Route path="/projects" element={<ProjectsPage />} /><Route path="/projects/:slug" element={<ProjectDetailPage />} /><Route path="/interviews" element={<InterviewPage />} /><Route path="/revision" element={<RevisionPage />} /><Route path="/login/*" element={<LoginPage />} /><Route path="/signup/*" element={<SignupPage />} /><Route path="/profile/*" element={<ProtectedRoute><ProfilePage /></ProtectedRoute>} />{['/forgot-password', '/reset-password', '/verify-email'].map((path) => <Route key={path} path={path} element={<Navigate to="/login" replace />} />)}<Route path="*" element={<NotFoundPage />} /></Routes></Suspense>
      <footer className="app-footer"><span>DEEPNOVA <i>·</i> Learn by understanding</span><span>Made for the long way in.</span></footer>
    </main>
    {searchOpen && <CommandSearch close={() => setSearchOpen(false)} openLesson={openLesson} />}
  </div>
}

function Avatar({ user, className }: { user: { name: string; avatarUrl: string | null } | null; className: string }) {
  if (user?.avatarUrl) return <img src={user.avatarUrl} alt="" className={`${className} avatar-image`} />
  return <span className={className}>{user ? user.name.slice(0, 1).toUpperCase() : 'G'}</span>
}

function AccountControl() {
  const auth = useAuth()
  if (auth.status === 'loading') return <span className="auth-status top-account" role="status" aria-label="Checking your session"><LoaderCircle size={16} className="auth-spinner" /></span>
  if (auth.status === 'authenticated') return <div className="top-account"><UserButton userProfileUrl="/profile" userProfileMode="navigation" /></div>
  if (!auth.configured || auth.unavailable) return null
  return <div className="top-account"><Link to="/login" className="auth-nav-link">Sign in</Link><Link to="/signup" className="button button-dark top-signup">Create account</Link></div>
}

function SidebarLink({ to, icon, label }: { to: string; icon: React.ReactNode; label: string }) {
  return <NavLink to={to} end={to === '/'} className={({ isActive }) => `nav-item ${isActive ? 'nav-item-active' : ''}`}>{icon}<span>{label}</span>{label === 'Playground' && <small>NEW</small>}</NavLink>
}

function CommandSearch({ close, openLesson }: { close: () => void; openLesson: (slug: string) => void }) {
  const [query, setQuery] = useState('')
  const dialogRef = useRef<HTMLElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    const returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
    inputRef.current?.focus()
    return () => returnFocus?.focus()
  }, [])
  const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean)
  const results = lessons.filter((lesson) => terms.every((term) => lessonSearchText(lesson).includes(term))).slice(0, 6)
  return <div className="command-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) close() }}><section ref={dialogRef} className="command-dialog" role="dialog" aria-modal="true" aria-label="Search lessons" onKeyDown={(event) => {
    if (event.key !== 'Tab') return
    const focusable = dialogRef.current?.querySelectorAll<HTMLElement>('input:not([disabled]), button:not([disabled]), a[href]')
    if (!focusable?.length) return
    const first = focusable[0]
    const last = focusable[focusable.length - 1]
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
  }}><div className="command-input"><Search size={18} /><input ref={inputRef} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search lessons and concepts..." /><button onClick={close} aria-label="Close search"><X size={15} /></button></div><div className="command-results"><span className="command-section-label">{query ? 'MATCHING LESSONS' : 'START EXPLORING'}</span>{results.map((lesson) => <button key={lesson.slug} onClick={() => openLesson(lesson.slug)}><span className="command-result-icon"><BookOpen size={15} /></span><span><b>{lesson.title}</b><small>{lesson.module} · {lesson.estimatedMinutes} min</small></span><ArrowRight size={15} /></button>)}{!results.length && <p className="command-empty">No matches yet. Try a different phrase.</p>}</div><div className="command-footer"><span><kbd>ESC</kbd> to close</span><Link to="/search" onClick={close}>Advanced search <ArrowRight size={13} /></Link></div></section></div>
}

export default App
