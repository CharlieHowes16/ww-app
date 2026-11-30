import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { LoginForm } from '@/components/login-form';
import { authState } from '@/lib/config';
import { readSession, SESSION_COOKIE } from '@/lib/session';

function safeNext(value: string | undefined): string {
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.startsWith('/login')) return '/';
  return value;
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const auth = authState();
  const jar = await cookies();
  if (auth.mode !== 'misconfigured' && readSession(jar.get(SESSION_COOKIE)?.value, auth.secret)) redirect('/');
  const params = await searchParams;
  return (
    <LoginForm
      demo={auth.mode === 'demo'}
      misconfigured={auth.mode === 'misconfigured' ? auth.message : ''}
      showDemoPassword={auth.mode === 'demo' && auth.passwordIsDefault}
      next={safeNext(params.next)}
    />
  );
}
