import React, { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { linkTo } from '../../lib/router';
import type { UserRole } from '../../types';
import { AquaSentinelLogo } from '../common/AquaSentinelLogo';

const ROLES: Array<{ role: UserRole; title: string }> = [
  { role: 'admin', title: 'Facility admin' },
  { role: 'technician', title: 'Repair worker' },
  { role: 'resident', title: 'Resident' },
];

const Field: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <label className="block">
    <span className="mb-1.5 block text-sm">{label}</span>
    {children}
  </label>
);

export const LoginPage: React.FC = () => {
  const { login, supabaseConfigured, supabaseUrl, setSupabaseCredentials, signInWithSupabaseAuth, signUpWithSupabaseAuth, buildings } = useApp();

  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [role, setRole] = useState<UserRole>('admin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [buildingId, setBuildingId] = useState('BLD-102');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [connecting, setConnecting] = useState(false);
  const [url, setUrl] = useState(supabaseUrl || '');
  const [key, setKey] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (mode === 'signup' && password.length < 6) {
      setError('Use a password with at least 6 characters');
      return;
    }
    setBusy(true);
    try {
      // On success the session, with the role stored on the account, comes from AppContext.
      if (mode === 'signin') {
        const res = await signInWithSupabaseAuth(email, password);
        if (!res.success) setError(res.error || 'Could not sign in. Check your email and password');
      } else {
        const res = await signUpWithSupabaseAuth(email, password, role, fullName.trim(), role === 'resident' ? buildingId : undefined);
        if (!res.success) setError(res.error || 'Could not create the account');
        else if (res.confirmationRequired) {
          setNotice(`We sent a link to ${email}. Open it to confirm the account, then sign in.`);
          setMode('signin');
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reach Supabase');
    } finally {
      setBusy(false);
    }
  };

  const connect = (e: React.FormEvent) => {
    e.preventDefault();
    setSupabaseCredentials(url.trim(), key.trim());
    setConnecting(false);
  };

  return (
    <div className="flex min-h-screen flex-col bg-page">
      <header className="flex h-16 items-center px-4 sm:px-8">
        <a {...linkTo('/')} aria-label="Aqua Sentinel, home"><AquaSentinelLogo showText /></a>
      </header>

      <main className="mx-auto grid w-full max-w-[880px] flex-1 content-start gap-6 px-4 py-8 sm:py-16 md:grid-cols-[1fr_300px]">
        <section className="rounded-xl border border-line bg-white p-6 sm:p-8">
          <h1 className="display text-2xl">{mode === 'signin' ? 'Sign in' : 'Create an account'}</h1>

          {!supabaseConfigured || connecting ? (
            <form onSubmit={connect} className="mt-3 space-y-4">
              <p className="text-sm leading-6 text-ink-2">
                Accounts live in your own Supabase project. Paste its URL and anon key from Project Settings, API. You only need to do this once in this browser.
              </p>
              <Field label="Project URL">
                <input className="field" type="url" required placeholder="https://your-project.supabase.co" value={url} onChange={(e) => setUrl(e.target.value)} />
              </Field>
              <Field label="Anon key">
                <input className="field font-mono" type="password" required value={key} onChange={(e) => setKey(e.target.value)} />
              </Field>
              <div className="flex gap-2">
                <button type="submit" className="btn-primary">Connect Supabase</button>
                {supabaseConfigured && <button type="button" className="btn-quiet" onClick={() => setConnecting(false)}>Cancel</button>}
              </div>
            </form>
          ) : (
            <form onSubmit={submit} className="mt-6 space-y-4">
              {error && <p role="alert" className="rounded-lg bg-wet-tint px-3 py-2.5 text-sm text-wet">{error}</p>}
              {notice && <p role="status" className="rounded-lg bg-ok-tint px-3 py-2.5 text-sm text-ok">{notice}</p>}

              {mode === 'signup' && (
                <>
                  <Field label="Full name">
                    <input className="field" required autoComplete="name" value={fullName} onChange={(e) => setFullName(e.target.value)} />
                  </Field>
                  <Field label="Role">
                    <select className="field cursor-pointer" value={role} onChange={(e) => setRole(e.target.value as UserRole)}>
                      {ROLES.map((r) => <option key={r.role} value={r.role}>{r.title}</option>)}
                    </select>
                  </Field>
                  {role === 'resident' && (
                    <Field label="Building">
                      <select className="field cursor-pointer" value={buildingId} onChange={(e) => setBuildingId(e.target.value)}>
                        {buildings.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                      </select>
                    </Field>
                  )}
                </>
              )}
              <Field label="Email">
                <input className="field" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
              </Field>
              <Field label="Password">
                <span className="relative block">
                  <input
                    className="field pr-11"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-0 top-0 flex h-10 w-10 cursor-pointer items-center justify-center text-ink-3 hover:text-ink"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </span>
              </Field>

              <button type="submit" disabled={busy} className="btn-primary h-10 w-full">
                {busy ? 'One moment' : mode === 'signin' ? 'Sign in' : 'Create account'}
              </button>
              <div className="flex flex-wrap justify-between gap-2 text-sm">
                <button
                  type="button"
                  className="cursor-pointer text-water hover:text-water-deep"
                  onClick={() => {
                    setMode(mode === 'signin' ? 'signup' : 'signin');
                    setError(null);
                  }}
                >
                  {mode === 'signin' ? 'Create an account' : 'I already have an account'}
                </button>
                <button type="button" className="cursor-pointer text-ink-3 hover:text-ink" onClick={() => setConnecting(true)}>Change Supabase project</button>
              </div>
            </form>
          )}
        </section>

        <section className="self-start md:pt-8">
          <h2 className="text-base">Or try the demo</h2>
          <p className="mt-1 text-sm leading-6 text-ink-2">Sample campus data, no account needed</p>
          <div className="mt-4 space-y-2">
            {ROLES.map((r) => (
              <button key={r.role} className="btn-quiet w-full justify-start" onClick={() => login(r.role)}>{r.title}</button>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
};
