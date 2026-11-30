import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { Shell } from '@/components/shell';
import { sessionSecret } from '@/lib/config';
import { readSession, SESSION_COOKIE } from '@/lib/session';

export default async function MainLayout({ children }: { children: React.ReactNode }) {
  const jar = await cookies();
  if (!readSession(jar.get(SESSION_COOKIE)?.value, sessionSecret())) redirect('/login');
  return <Shell>{children}</Shell>;
}
