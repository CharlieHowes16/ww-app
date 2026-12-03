import { londonToday } from "@/lib/dates";
import { demoNotes } from "@/lib/demo";
import { googleReady } from "@/lib/config";
import { googleHttpStatus } from "@/lib/errors";
import { loadNotes, saveNotes } from "@/lib/google";
import { emptyNote, isNoteCategory, type Note } from "@/lib/notes";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!googleReady()) {
    return Response.json({ source: "demo", today: londonToday(), notes: demoNotes(londonToday()) });
  }
  try {
    const result = await loadNotes();
    return Response.json({ ...result, today: londonToday() });
  } catch (err) {
    const error = err instanceof Error ? err.message : "Could not load notes.";
    return Response.json({ error }, { status: googleHttpStatus(error, 502) });
  }
}

export async function PUT(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { notes?: Note[] };
  const notes = Array.isArray(body.notes) ? body.notes.slice(0, 500).map(clean) : [];
  if (!googleReady()) return Response.json({ source: "demo", notes });
  try {
    const saved = await saveNotes(notes);
    return Response.json({ source: "live", notes: saved });
  } catch (err) {
    const error = err instanceof Error ? err.message : "Could not save notes.";
    return Response.json({ error }, { status: googleHttpStatus(error, 502) });
  }
}

function clean(note: Note): Note {
  const category = isNoteCategory(String(note.category || "")) ? note.category : "General";
  return emptyNote({
    id: String(note.id || "").slice(0, 80) || crypto.randomUUID(),
    body: String(note.body || "").slice(0, 8000),
    category,
    pinned: Boolean(note.pinned),
    done: Boolean(note.done),
    createdAt: String(note.createdAt || new Date().toISOString()).slice(0, 40),
    updatedAt: String(note.updatedAt || new Date().toISOString()).slice(0, 40),
  });
}
