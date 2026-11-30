import { NextResponse } from 'next/server';
import { errorMessage, requireApi } from '@/lib/http';
import { startUpload } from '@/lib/upload-service';
import type { UploadInput } from '@/lib/upload-plan';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const denied = await requireApi();
  if (denied) return denied;
  try {
    const body = await request.json();
    return NextResponse.json(await startUpload(body as UploadInput));
  } catch (err) {
    return NextResponse.json({ ok: false, error: errorMessage(err, 'Could not start the upload.') }, { status: 400 });
  }
}
