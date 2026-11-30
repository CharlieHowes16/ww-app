import { NextResponse } from 'next/server';
import { authState } from '@/lib/config';
import { passwordsMatch, sessionCookie, signSession } from '@/lib/session';

const attempts = new Map<string, { count: number; reset: number }>();

export async function POST(request: Request) {
  const auth = authState();
  if (auth.mode === 'misconfigured') {
    return NextResponse.json({ ok: false, error: auth.message }, { status: 503 });
  }
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';
  const now = Date.now();
  const hit = attempts.get(ip);
  if (hit && hit.reset > now && hit.count >= 12) {
    return NextResponse.json({ ok: false, error: 'Too many tries. Wait a minute and try again.' }, { status: 429 });
  }
  const body = await request.json().catch(() => ({}));
  const password = String((body as { password?: string }).password || '');
  if (!passwordsMatch(password, auth.password)) {
    const current = hit && hit.reset > now ? hit : { count: 0, reset: now + 60_000 };
    current.count += 1;
    attempts.set(ip, current);
    return NextResponse.json({ ok: false, error: 'Wrong password.' }, { status: 401 });
  }
  attempts.delete(ip);
  const response = NextResponse.json({ ok: true });
  response.headers.set('Set-Cookie', sessionCookie(signSession(auth.secret)));
  return response;
}
