import { NextResponse } from 'next/server';
import { authState } from '@/lib/config';
import { createNote, deleteNote, listNotes, updateNote } from '@/lib/google';
import { errorMessage, requireApi } from '@/lib/http';
import { DEMO_NOTES } from '@/lib/note-seed';
import { cleanNoteDraft } from '@/lib/notes-model';

export const dynamic = 'force-dynamic';

export async function GET() {
  const denied = await requireApi();
  if (denied) return denied;
  const auth = authState();
  if (auth.mode === 'demo') return NextResponse.json({ ok: true, demo: true, notes: DEMO_NOTES });
  if (auth.mode !== 'live') return NextResponse.json({ ok: false, error: auth.message }, { status: 503 });
  try {
    return NextResponse.json({ ok: true, demo: false, notes: await listNotes(auth.google) });
  } catch (err) {
    return NextResponse.json({ ok: false, error: errorMessage(err, 'Could not load notes.') }, { status: 502 });
  }
}

export async function POST(request: Request) {
  const denied = await requireApi();
  if (denied) return denied;
  const auth = authState();
  if (auth.mode !== 'live') return NextResponse.json({ ok: false, error: 'Demo notes stay on this device.' }, { status: 400 });
  const body = await request.json().catch(() => ({}));
  const cleaned = cleanNoteDraft(body as { text?: string; category?: string });
  if ('error' in cleaned) return NextResponse.json({ ok: false, error: cleaned.error }, { status: 400 });
  try {
    const notes = await createNote(auth.google, cleaned.category, cleaned.text);
    return NextResponse.json({ ok: true, notes });
  } catch (err) {
    return NextResponse.json({ ok: false, error: errorMessage(err, 'Could not save the note.') }, { status: 502 });
  }
}

export async function PATCH(request: Request) {
  const denied = await requireApi();
  if (denied) return denied;
  const auth = authState();
  if (auth.mode !== 'live') return NextResponse.json({ ok: false, error: 'Demo notes stay on this device.' }, { status: 400 });
  const body = await request.json().catch(() => ({})) as { id?: string; text?: string; category?: string; done?: boolean };
  if (!body.id) return NextResponse.json({ ok: false, error: 'Missing note.' }, { status: 400 });
  if (body.text != null || body.category != null) {
    const cleaned = cleanNoteDraft({ text: body.text ?? 'ok', category: body.category });
    if (body.text != null && 'error' in cleaned) return NextResponse.json({ ok: false, error: cleaned.error }, { status: 400 });
  }
  try {
    const notes = await updateNote(auth.google, body.id, { text: body.text, category: body.category, done: body.done });
    return NextResponse.json({ ok: true, notes });
  } catch (err) {
    return NextResponse.json({ ok: false, error: errorMessage(err, 'Could not update the note.') }, { status: 502 });
  }
}

export async function DELETE(request: Request) {
  const denied = await requireApi();
  if (denied) return denied;
  const auth = authState();
  if (auth.mode !== 'live') return NextResponse.json({ ok: false, error: 'Demo notes stay on this device.' }, { status: 400 });
  const body = await request.json().catch(() => ({})) as { id?: string };
  if (!body.id) return NextResponse.json({ ok: false, error: 'Missing note.' }, { status: 400 });
  try {
    const notes = await deleteNote(auth.google, body.id);
    return NextResponse.json({ ok: true, notes });
  } catch (err) {
    return NextResponse.json({ ok: false, error: errorMessage(err, 'Could not delete the note.') }, { status: 502 });
  }
}
