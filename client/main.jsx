import { Suspense, lazy, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Menu, X } from 'lucide-react';
import { request, messageFor } from './api.js';
import { LandingPage } from './features/landing/LandingPage.jsx';
import { SmoothScroll } from './components/SmoothScroll.jsx';
import { SweetyLockup } from './components/SweetyLogo.jsx';
import { cn } from '@/lib/utils.js';
import './styles.css';

const AccountForm = lazy(() =>
  import('./features/accounts/AccountForm.jsx').then(m => ({ default: m.AccountForm }))
);
const Dashboard = lazy(() =>
  import('./Dashboard.jsx').then(m => ({ default: m.Dashboard }))
);

const AUTH_EVENT_KEY = 'sweety-auth-sync';

function readLocation() {
  if (typeof window === 'undefined') return { path: '/', mode: 'login' };
  const params = new URLSearchParams(window.location.search);
  const raw = window.location.pathname || '/';
  const path = raw.length > 1 ? raw.replace(/\/+$/, '') : raw;
  return {
    path,
    mode: params.get('mode') === 'register' ? 'register' : 'login'
  };
}

function broadcastAuth(type) {
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel('sweety-auth');
      ch.postMessage({ type });
      ch.close();
    }
    window.localStorage?.setItem(AUTH_EVENT_KEY, JSON.stringify({ type, at: Date.now() }));
  } catch {
    // Ignore storage/channel restrictions
  }
}

function useReducedMotion() {
  const [reduced, setReduced] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  );

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  return reduced;
}

function App() {
  const [patient, setPatient] = useState(null);
  const [calendar, setCalendar] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [logoutError, setLogoutError] = useState('');
  const [loggingOut, setLoggingOut] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const [route, setRoute] = useState(readLocation);
  const reducedMotion = useReducedMotion();

  function navigate(target) {
    setMenuOpen(false);
    if (typeof window !== 'undefined') {
      window.history.pushState({}, '', target);
      window.scrollTo({ top: 0, behavior: reducedMotion ? 'auto' : 'smooth' });
    }
    setRoute(readLocation());
  }

  useEffect(() => {
    const onPopState = () => {
      setMenuOpen(false);
      setRoute(readLocation());
    };
    const onKeyDown = event => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('popstate', onPopState);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('popstate', onPopState);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const options = { signal: controller.signal };
    Promise.all([
      request('/calendar', options),
      request('/auth/session', options).catch(() => ({ patient: null }))
    ])
      .then(([result, session]) => {
        setPatient(session?.patient ?? null);
        setCalendar(result);
        setLoadError('');
      })
      .catch(error => {
        if (!controller.signal.aborted) setLoadError(messageFor(error));
      });
    return () => controller.abort();
  }, [attempt]);

  // Cross-tab logout/login sync + session & calendar refresh on window focus
  useEffect(() => {
    let channel;
    const handleSync = type => {
      if (type === 'logout') {
        setPatient(null);
        if (readLocation().path === '/dashboard') navigate('/login');
      } else if (type === 'login') {
        setAttempt(value => value + 1);
      }
    };

    if (typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel('sweety-auth');
      channel.onmessage = event => handleSync(event.data?.type);
    }

    const onStorage = event => {
      if (event.key !== AUTH_EVENT_KEY || !event.newValue) return;
      try {
        handleSync(JSON.parse(event.newValue).type);
      } catch {
        // Ignore malformed storage payload
      }
    };

    const syncOnFocus = () => {
      if (document.visibilityState === 'hidden') return;
      request('/calendar')
        .then(result => setCalendar(result))
        .catch(() => {});
      request('/auth/session')
        .then(session => setPatient(session?.patient ?? null))
        .catch(() => {});
    };

    window.addEventListener('storage', onStorage);
    window.addEventListener('focus', syncOnFocus);
    document.addEventListener('visibilitychange', syncOnFocus);

    return () => {
      channel?.close();
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('focus', syncOnFocus);
      document.removeEventListener('visibilitychange', syncOnFocus);
    };
  }, []);

  async function logout() {
    setMenuOpen(false);
    setLogoutError('');
    setLoggingOut(true);
    try {
      await request('/auth/logout', { method: 'POST' });
      setPatient(null);
      broadcastAuth('logout');
      navigate('/');
    } catch (error) {
      setLogoutError(messageFor(error));
    } finally {
      setLoggingOut(false);
    }
  }

  function handleLogin(loggedInPatient) {
    setPatient(loggedInPatient);
    broadcastAuth('login');
    const currentPath = readLocation().path;
    if (currentPath === '/login' || currentPath === '/auth') {
      navigate('/dashboard');
    }
  }

  const isAuthRoute = route.path === '/login' || route.path === '/auth';
  const isDashboardRoute = route.path === '/dashboard';
  const isLandingRoute = !isAuthRoute && !isDashboardRoute;

  return (
    <div className="relative min-h-screen bg-[#EDEDEB] text-[#0B3B36]">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-20 bg-[radial-gradient(60%_50%_at_18%_12%,rgba(30,140,132,0.09),transparent_70%),radial-gradient(55%_45%_at_85%_85%,rgba(11,59,54,0.06),transparent_68%),#EDEDEB]"
      />

      <SmoothScroll reducedMotion={reducedMotion} />

      {/* Fixed floating glassmorphic pill header on Landing; clean bar on Auth (Dashboard uses its own sidebar shell) */}
      {!(patient && (isDashboardRoute || isAuthRoute)) && (
        <header
          className={cn(
            'z-40',
            isLandingRoute
              ? 'fixed inset-x-0 top-0 px-4 pt-4 sm:px-8'
              : 'sticky top-0 border-b border-slate-300/70 bg-[#EDEDEB]/85 backdrop-blur-md text-[#0B3B36]'
          )}
        >
          <div
            className={cn(
              'mx-auto flex items-center justify-between gap-4',
              isLandingRoute
                ? 'max-w-[1240px] rounded-full border border-slate-300/70 bg-white/85 px-4 py-2.5 text-[#0B3B36] backdrop-blur-md shadow-sm'
                : 'min-h-[68px] max-w-[1240px] px-4 sm:px-8'
            )}
          >
            <a
              href="/"
              onClick={event => {
                event.preventDefault();
                navigate('/');
              }}
              className="flex items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 focus-visible:ring-offset-2 rounded-lg"
            >
              <SweetyLockup compact />
            </a>

            {/* Desktop Navigation */}
            <nav aria-label="Primary" className="hidden md:flex items-center justify-end gap-2 text-xs font-semibold sm:text-sm">
              {patient ? (
                <>
                  {!isDashboardRoute && (
                    <button
                      type="button"
                      onClick={() => navigate('/dashboard')}
                      className="inline-flex h-8 items-center rounded-full px-3 text-xs font-semibold text-[#0B3B36] transition-colors hover:bg-slate-100 cursor-pointer"
                    >
                      Dashboard
                    </button>
                  )}
                  <span className="max-w-[160px] truncate">{patient.name}</span>
                  <button
                    type="button"
                    onClick={logout}
                    disabled={loggingOut}
                    className="inline-flex h-8 items-center rounded-full border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 shadow-2xs transition-colors hover:bg-slate-50 disabled:opacity-55 cursor-pointer"
                  >
                    Log out
                  </button>
                </>
              ) : (
                !isAuthRoute && (
                  <>
                    <button
                      type="button"
                      onClick={() => navigate('/login')}
                      className="inline-flex h-8 items-center rounded-full px-3 text-xs font-semibold text-[#0B3B36] transition-colors hover:bg-slate-100 cursor-pointer"
                    >
                      Log in
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('/login?mode=register')}
                      className="inline-flex h-8 items-center rounded-full bg-[#0B3B36] px-3.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#08332E] cursor-pointer"
                    >
                      Get started
                    </button>
                  </>
                )
              )}
            </nav>

            {/* Mobile Hamburger Toggle */}
            <div className="flex items-center gap-2 md:hidden">
              <button
                type="button"
                aria-expanded={menuOpen}
                aria-controls="mobile-nav-menu"
                aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
                onClick={() => setMenuOpen(open => !open)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-full text-[#0B3B36] transition-colors hover:bg-slate-100 cursor-pointer"
              >
                {menuOpen ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
              </button>
            </div>
          </div>

          {/* Mobile Hamburger Dropdown Panel */}
          {menuOpen && (
            <nav
              id="mobile-nav-menu"
              aria-label="Mobile navigation"
              className="mx-auto mt-2 max-w-[1240px] rounded-2xl border border-slate-300/80 bg-white/95 p-4 text-[#0B3B36] shadow-lg backdrop-blur-md md:hidden"
            >
              <div className="grid gap-2">
                {patient ? (
                  <>
                    <p className="px-2 py-1 text-xs font-semibold opacity-75">{patient.name}</p>
                    {!isDashboardRoute && (
                      <button
                        type="button"
                        className="flex h-10 items-center rounded-xl px-3 text-left text-sm font-semibold hover:bg-slate-100 cursor-pointer"
                        onClick={() => navigate('/dashboard')}
                      >
                        Dashboard
                      </button>
                    )}
                    <button
                      type="button"
                      className="flex h-10 items-center rounded-xl border border-slate-200 bg-white px-3 text-left text-sm font-semibold hover:bg-slate-50 disabled:opacity-55 cursor-pointer"
                      onClick={logout}
                      disabled={loggingOut}
                    >
                      Log out
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      className="flex h-10 items-center rounded-xl px-3 text-left text-sm font-semibold hover:bg-slate-100 cursor-pointer"
                      onClick={() => navigate('/login')}
                    >
                      Log in
                    </button>
                    <button
                      type="button"
                      className="flex h-10 items-center rounded-xl bg-[#0B3B36] px-3 text-left text-sm font-semibold text-white hover:bg-[#08332E] cursor-pointer"
                      onClick={() => navigate('/login?mode=register')}
                    >
                      Get started
                    </button>
                  </>
                )}
              </div>
            </nav>
          )}
        </header>
      )}

      {logoutError && (
        <div className={cn('mx-auto max-w-[1240px] px-4 sm:px-8', isLandingRoute ? 'pt-24' : 'pt-4')}>
          <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-[#B91C1C]" role="alert">
            {logoutError}
          </p>
        </div>
      )}

      {/* Render public LandingPage independently of calendar API status */}
      {isLandingRoute ? (
        <LandingPage
          onNavigate={navigate}
          patient={patient}
          reducedMotion={reducedMotion}
        />
      ) : loadError ? (
        <main className="mx-auto max-w-[1240px] px-4 py-8 sm:px-8">
          <p className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-[#B91C1C]" role="alert">
            {loadError}
          </p>
          <button
            type="button"
            className="inline-flex h-10 items-center rounded-full bg-slate-900 px-5 text-sm font-semibold text-white hover:bg-slate-800 cursor-pointer"
            onClick={() => {
              setLoadError('');
              setAttempt(value => value + 1);
            }}
          >
            Try again
          </button>
        </main>
      ) : !calendar ? (
        <main className="mx-auto max-w-[1240px] px-4 py-10 sm:px-8">
          <p className="text-sm font-medium text-slate-600" role="status">
            Loading Sweety…
          </p>
        </main>
      ) : isAuthRoute ? (
        <Suspense
          fallback={
            <main className="mx-auto max-w-[1240px] px-4 py-10 sm:px-8">
              <p className="text-sm font-medium text-slate-600" role="status">
                Loading Sweety…
              </p>
            </main>
          }
        >
          {patient ? (
            <Dashboard
              calendar={calendar}
              patient={patient}
              onLogout={logout}
              loggingOut={loggingOut}
              onNavigate={navigate}
              onSessionExpired={() => {
                setPatient(null);
                navigate('/login');
              }}
              reducedMotion={reducedMotion}
            />
          ) : (
            <AccountForm onLogin={handleLogin} initialMode={route.mode} onBack={() => navigate('/')} />
          )}
        </Suspense>
      ) : (
        <Suspense
          fallback={
            <main className="mx-auto max-w-[1240px] px-4 py-10 sm:px-8">
              <p className="text-sm font-medium text-slate-600" role="status">
                Loading Sweety…
              </p>
            </main>
          }
        >
          {patient ? (
            <Dashboard
              calendar={calendar}
              patient={patient}
              onLogout={logout}
              loggingOut={loggingOut}
              onNavigate={navigate}
              onSessionExpired={() => {
                setPatient(null);
                navigate('/login');
              }}
              reducedMotion={reducedMotion}
            />
          ) : (
            <AccountForm onLogin={handleLogin} initialMode="login" onBack={() => navigate('/')} />
          )}
        </Suspense>
      )}
    </div>
  );
}

createRoot(document.getElementById('root')).render(<App />);
