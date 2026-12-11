import { useEffect, useRef, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { messageFor, request } from '../../api.js';
import { Button } from '@/components/ui/button.jsx';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card.jsx';
import { Input } from '@/components/ui/input.jsx';
import { Label } from '@/components/ui/label.jsx';

export function AccountForm({ onLogin, initialMode = 'login', onBack }) {
  const [register, setRegister] = useState(initialMode === 'register');
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState('');
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    setRegister(initialMode === 'register');
    setError(null);
    setNotice('');
  }, [initialMode]);

  async function submit(event) {
    event.preventDefault();
    setError(null);
    setNotice('');
    setBusy(true);
    const form = event.currentTarget;
    try {
      const data = Object.fromEntries(new FormData(form));
      const result = await request(register ? '/auth/register' : '/auth/login', { method: 'POST', data });
      if (!mountedRef.current) return;
      if (register) {
        form.reset();
        setRegister(false);
        if (typeof window !== 'undefined') window.history.replaceState({}, '', '/login');
        setNotice(result.message);
      } else {
        onLogin(result.patient);
      }
    } catch (failure) {
      if (!mountedRef.current) return;
      setError({ text: messageFor(failure), field: failure.field });
    } finally {
      if (mountedRef.current) setBusy(false);
    }
  }

  return (
    <main className="mx-auto grid min-h-[calc(100vh-80px)] max-w-[1160px] items-center gap-12 px-4 py-10 sm:px-8 sm:py-16 lg:grid-cols-12">
      <section className="grid gap-5 lg:col-span-6">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="inline-flex w-fit items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-[#1E8C84] transition-colors hover:text-[#0B3B36] cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to overview</span>
          </button>
        )}

        <p className="text-xs font-bold uppercase tracking-[0.22em] text-[#1E8C84]">Patient Portal</p>

        <h1 className="text-4xl font-light tracking-tight text-[#072B27] sm:text-5xl sm:leading-[1.06]">
          {register ? 'Create your patient record' : 'Sign in to your glucose log'}
        </h1>

        <p className="max-w-md text-base leading-relaxed text-[#284743]">
          Record up to four structured readings per day in mg/dl. Your readings and clinical reports remain strictly
          isolated to your account.
        </p>

        <dl className="mt-2 grid max-w-md grid-cols-3 gap-4 border-t border-slate-300/80 pt-5 text-xs">
          <div>
            <dt className="text-[#284743]">Daily slots</dt>
            <dd className="mt-1 text-base font-semibold text-[#072B27] tabular-nums">4 / day</dd>
          </div>
          <div>
            <dt className="text-[#284743]">Range</dt>
            <dd className="mt-1 text-base font-semibold text-[#072B27] tabular-nums">40–600</dd>
          </div>
          <div>
            <dt className="text-[#284743]">Units</dt>
            <dd className="mt-1 text-base font-semibold text-[#1E8C84]">mg/dl</dd>
          </div>
        </dl>
      </section>

      <Card
        className="border-slate-300/80 bg-white/95 shadow-[0_18px_40px_-20px_rgba(11,59,54,0.18)] lg:col-span-6 lg:w-full lg:max-w-md lg:justify-self-end"
        aria-labelledby="account-heading"
      >
        <CardHeader className="border-b border-slate-200/70 pb-5">
          <CardTitle id="account-heading" className="text-xl font-semibold text-[#072B27]">
            {register ? 'Create an account' : 'Log in to Sweety'}
          </CardTitle>
          <CardDescription className="text-[#284743]">
            {register ? 'Set up your personal glucose log.' : 'Access your saved readings and reports.'}
          </CardDescription>
        </CardHeader>

        <CardContent className="grid gap-4 pt-6">
          {notice && (
            <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm font-semibold text-emerald-900" role="status">
              {notice}
            </p>
          )}

          <form onSubmit={submit} className="grid gap-4">
            {register && (
              <div className="grid gap-1.5">
                <Label htmlFor="account-name" className="text-[#072B27]">Name</Label>
                <Input
                  id="account-name"
                  name="name"
                  autoComplete="name"
                  required
                  maxLength={100}
                  className="h-11 border-slate-300/90"
                  aria-invalid={error?.field === 'name'}
                />
              </div>
            )}

            <div className="grid gap-1.5">
              <Label htmlFor="account-email" className="text-[#072B27]">Email address</Label>
              <Input
                id="account-email"
                name="email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={event => setEmail(event.target.value)}
                required
                maxLength={254}
                className="h-11 border-slate-300/90"
                aria-invalid={error?.field === 'email'}
              />
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="account-password" className="text-[#072B27]">Password</Label>
              <Input
                id="account-password"
                key={register ? 'new' : 'current'}
                name="password"
                type="password"
                required
                minLength={register ? 8 : undefined}
                autoComplete={register ? 'new-password' : 'current-password'}
                className="h-11 border-slate-300/90"
                aria-invalid={error?.field === 'password'}
              />
              {register && <small className="text-xs text-[#284743]">Use at least 8 characters.</small>}
            </div>

            {error && (
              <p className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-semibold text-[#B91C1C]" role="alert">
                {error.text}
              </p>
            )}

            <Button
              type="submit"
              disabled={busy}
              className="mt-1 h-11 w-full rounded-full bg-[#0B3B36] text-white hover:bg-[#08332E]"
            >
              {register ? 'Create account' : 'Log in'}
            </Button>
          </form>

          <div className="border-t border-slate-200/70 pt-4">
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                const next = !register;
                setRegister(next);
                setError(null);
                setNotice('');
                if (typeof window !== 'undefined') {
                  window.history.replaceState({}, '', next ? '/login?mode=register' : '/login');
                }
              }}
              className="text-xs font-semibold text-[#1E8C84] transition-colors hover:text-[#0B3B36] hover:underline cursor-pointer"
            >
              {register ? 'Already have an account? Log in' : 'New patient? Create an account'}
            </button>
          </div>
        </CardContent>
      </Card>
    </main>
  );
}
