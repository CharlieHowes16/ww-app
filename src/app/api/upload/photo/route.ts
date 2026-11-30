import { NextResponse } from 'next/server';
import { errorMessage, requireApi } from '@/lib/http';
import { addUploadPhoto } from '@/lib/upload-service';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const denied = await requireApi();
  if (denied) return denied;
  try {
    const form = await request.formData();
    const token = String(form.get('token') || '');
    const index = Number(form.get('index'));
    const file = form.get('photo');
    if (!(file instanceof File)) return NextResponse.json({ ok: false, error: 'Missing photo.' }, { status: 400 });
    const bytes = Buffer.from(await file.arrayBuffer());
    return NextResponse.json(await addUploadPhoto(token, index, bytes));
  } catch (err) {
    return NextResponse.json({ ok: false, error: errorMessage(err, 'Could not save that photo.') }, { status: 400 });
  }
}
