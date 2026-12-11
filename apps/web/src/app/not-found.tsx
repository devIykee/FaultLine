import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="app grid min-h-[60vh] place-items-center px-6 py-16 text-center">
      <div>
        <h1 className="page-title">Nothing here</h1>
        <p className="mt-3 text-[15px] text-ink-2">
          This burst, rift or page doesn't exist, or it has aged out.
        </p>
        <Link className="btn btn-dark mt-6 h-11 px-5" href="/">
          Go to the briefing
        </Link>
      </div>
    </main>
  );
}
