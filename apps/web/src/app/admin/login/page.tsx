import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { Logo } from '@/components/Logo';
import { adminEnabled, isAdmin } from '@/server/admin';
import { login } from '../actions';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Admin sign-in', robots: { index: false, follow: false } };

const ERRORS: Record<string, string> = {
  wrong: 'That password is wrong.',
  rate: 'Too many tries. Wait 10 minutes and try again.',
};

export default async function AdminLogin({ searchParams }: { searchParams: Promise<{ e?: string }> }) {
  if (!adminEnabled()) notFound();
  if (await isAdmin()) redirect('/admin');
  const { e } = await searchParams;
  const error = e ? ERRORS[e] : undefined;
  return (
    <main id="main" className="mx-auto flex min-h-[80vh] max-w-[380px] flex-col justify-center px-4">
      <div className="card card-pad">
        <div className="flex items-center gap-2.5">
          <Logo />
          <h1 className="t-h2">Faultline admin</h1>
        </div>
        <form action={login} className="mt-5 flex flex-col gap-3">
          <label className="t-label text-ink-2" htmlFor="password">
            Password
          </label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            className="input"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? 'login-error' : undefined}
          />
          {error && (
            <p id="login-error" className="t-small text-warn" role="alert">
              {error}
            </p>
          )}
          <button type="submit" className="btn btn-primary mt-1">
            Sign in
          </button>
        </form>
      </div>
    </main>
  );
}
