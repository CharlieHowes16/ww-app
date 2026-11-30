import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { authState } from './config';
import { readSession, SESSION_COOKIE } from './session';

export async function requireApi(): Promise<NextResponse | null> {
  const auth = authState();
  if (auth.mode === 'misconfigured') {
    return NextResponse.json({ ok: false, error: auth.message }, { status: 503 });
  }
  const jar = await cookies();
  const session = readSession(jar.get(SESSION_COOKIE)?.value, auth.secret);
  if (!session) return NextResponse.json({ ok: false, error: 'Sign in required.' }, { status: 401 });
  return null;
}

export function errorMessage(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback;
}
