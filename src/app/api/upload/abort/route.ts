import { NextResponse } from 'next/server';
import { errorMessage, requireApi } from '@/lib/http';
import { abortUpload } from '@/lib/upload-service';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const denied = await requireApi();
  if (denied) return denied;
  try {
    const body = await request.json().catch(() => ({}));
    return NextResponse.json(await abortUpload(String((body as { token?: string }).token || '')));
  } catch (err) {
    return NextResponse.json({ ok: false, error: errorMessage(err, 'Could not cancel the upload.') }, { status: 400 });
  }
}