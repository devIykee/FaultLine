import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { streetRateVisible } from '@/server/features';

export const dynamic = 'force-dynamic';

/** Every Street Rate page answers 404 while an admin has Street Rate switched off (/admin). */
export default async function StreetRateLayout({ children }: { children: ReactNode }) {
  if (!(await streetRateVisible())) notFound();
  return children;
}
