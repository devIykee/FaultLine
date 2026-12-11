'use server';
import { type Settings, writeSetting } from '@faultline/db';
import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import {
  ADMIN_COOKIE,
  adminEnabled,
  isAdmin,
  loginAllowed,
  makeToken,
  passwordMatches,
  SESSION_MS,
} from '@/server/admin';
import { getDb } from '@/server/db';

const KEYS: (keyof Settings)[] = ['streetRateVisible', 'streetRateCollect'];

export async function login(form: FormData) {
  if (!adminEnabled()) redirect('/');
  if (!(await loginAllowed())) redirect('/admin/login?e=rate');
  if (!passwordMatches(String(form.get('password') ?? ''))) redirect('/admin/login?e=wrong');
  (await cookies()).set(ADMIN_COOKIE, makeToken(), {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/',
    maxAge: SESSION_MS / 1000,
  });
  redirect('/admin');
}

export async function logout() {
  (await cookies()).delete(ADMIN_COOKIE);
  redirect('/admin/login');
}

export async function setSetting(form: FormData) {
  if (!(await isAdmin())) redirect('/admin/login');
  const key = String(form.get('key')) as keyof Settings;
  if (!KEYS.includes(key)) redirect('/admin');
  const value = form.get('value') === '1';
  await writeSetting(await getDb(), key, value);
  // Every page reads the setting per request; this drops any cached render too.
  revalidatePath('/', 'layout');
  redirect(`/admin?saved=${key}`);
}
