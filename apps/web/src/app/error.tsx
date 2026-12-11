'use client';

import { useEffect } from 'react';

/** Shows the server's message when it's a setup problem (for example DATABASE_URL missing); otherwise a plain retry. */
export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error.digest ?? error.message);
  }, [error]);
  const setup = /DATABASE_URL|FIXTURE_MODE/.test(error.message);
  return (
    <main className="app grid min-h-[60vh] place-items-center px-6 py-16 text-center">
      <div className="max-w-[560px]">
        <h1 className="page-title">{setup ? 'Faultline isn’t set up yet' : 'Something went wrong'}</h1>
        <p className="mt-3 text-[15px] text-ink-2">
          {setup ? error.message : 'The page couldn’t load. Try again in a minute.'}
        </p>
        <button type="button" className="btn btn-dark mt-6 h-11 px-5" onClick={reset}>
          Try again
        </button>
      </div>
    </main>
  );
}
