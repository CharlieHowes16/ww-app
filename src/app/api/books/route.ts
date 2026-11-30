import { NextResponse } from 'next/server';
import { errorMessage, requireApi } from '@/lib/http';
import { loadBooks } from '@/lib/load-books';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const denied = await requireApi();
  if (denied) return denied;
  try {
    const fresh = new URL(request.url).searchParams.get('fresh') === '1';
    const payload = await loadBooks(fresh);
    return NextResponse.json(payload);
  } catch (err) {
    return NextResponse.json({ ok: false, error: errorMessage(err, 'Could not load the books.') }, { status: 502 });
  }
}
