import { NextResponse, type NextRequest } from 'next/server';
import { authState } from '@/lib/config';
import { readSession, SESSION_COOKIE } from '@/lib/session';

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (pathname === '/login' || pathname === '/api/auth/login' || pathname === '/api/auth/logout') {
    return NextResponse.next();
  }
  const auth = authState();
  const secret = auth.mode === 'misconfigured' ? null : auth.secret;
  const session = readSession(request.cookies.get(SESSION_COOKIE)?.value, secret);
  if (!session) {
    if (pathname.startsWith('/api/')) {
      return NextResponse.json({ ok: false, error: 'Sign in required.' }, { status: 401 });
    }
    const url = request.nextUrl.clone();
    url.pathname = '/login';
    url.search = '';
    if (pathname !== '/') url.searchParams.set('next', pathname);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|icons/|brand/|favicon.ico|sw.js|manifest.webmanifest|api/upload).*)'],
};
