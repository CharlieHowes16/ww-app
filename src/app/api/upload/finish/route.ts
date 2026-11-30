import { NextResponse } from 'next/server';
import { errorMessage, requireApi } from '@/lib/http';
import { finishUpload } from '@/lib/upload-service';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const denied = await requireApi();
  if (denied) return denied;
  try {
    const body = await request.json();
    return NextResponse.json(await finishUpload(String(body.token || '')));
  } catch (err) {
    return NextResponse.json({ ok: false, error: errorMessage(err, 'Could not finish the upload.') }, { status: 400 });
  }
}
