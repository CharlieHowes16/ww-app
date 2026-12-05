export const NOTES_STORAGE_KEY = "ww-notes-v1";

export const NOTE_CATEGORIES = ["App improvements", "Sourcing", "Operations", "General"] as const;
export type NoteCategory = (typeof NOTE_CATEGORIES)[number];

export const NOTE_HEADERS = ["ID", "CREATED AT", "UPDATED AT", "CATEGORY", "PINNED", "DONE", "BODY"] as const;

export type Note = {
  id: string;
  body: string;
  category: NoteCategory;
  pinned: boolean;
  done: boolean;
  createdAt: string;
  updatedAt: string;
};

export function isNoteCategory(value: string): value is NoteCategory {
  return (NOTE_CATEGORIES as readonly string[]).includes(value);
}

export function emptyNote(partial: Partial<Note> & { id: string; createdAt: string }): Note {
  const category = partial.category && isNoteCategory(partial.category) ? partial.category : "General";
  return {
    id: partial.id,
    body: partial.body ?? "",
    category,
    pinned: Boolean(partial.pinned),
    done: Boolean(partial.done),
    createdAt: partial.createdAt,
    updatedAt: partial.updatedAt || partial.createdAt,
  };
}

export function noteToRow(note: Note): string[] {
  return [
    note.id,
    note.createdAt,
    note.updatedAt,
    note.category,
    note.pinned ? "TRUE" : "FALSE",
    note.done ? "TRUE" : "FALSE",
    note.body,
  ];
}

function truthy(value: string): boolean {
  const s = value.trim().toLowerCase();
  return s === "true" || s === "yes" || s === "1" || s === "x";
}

export function parseNotes(display: string[][]): Note[] {
  if (!display.length) return [];
  const header = display[0].map((cell) => cell.trim().toLowerCase());
  const index = (name: string) => header.indexOf(name.toLowerCase());
  const idCol = index("ID");
  if (idCol === -1) return [];
  const cols = {
    id: idCol,
    created: index("CREATED AT"),
    updated: index("UPDATED AT"),
    category: index("CATEGORY"),
    pinned: index("PINNED"),
    done: index("DONE"),
    body: index("BODY"),
  };
  const notes: Note[] = [];
  for (let r = 1; r < display.length; r += 1) {
    const row = display[r] || [];
    const id = String(row[cols.id] || "").trim();
    const body = cols.body === -1 ? "" : String(row[cols.body] || "");
    if (!id && !body.trim()) continue;
    const categoryRaw = cols.category === -1 ? "" : String(row[cols.category] || "").trim();
    notes.push(
      emptyNote({
        id: id || `row-${r + 1}`,
        body,
        category: isNoteCategory(categoryRaw) ? categoryRaw : "General",
        pinned: cols.pinned !== -1 && truthy(String(row[cols.pinned] || "")),
        done: cols.done !== -1 && truthy(String(row[cols.done] || "")),
        createdAt: cols.created === -1 ? "" : String(row[cols.created] || ""),
        updatedAt: cols.updated === -1 ? "" : String(row[cols.updated] || ""),
      }),
    );
  }
  return notes;
}

export function sortNotes(notes: Note[]): Note[] {
  return [...notes].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    if (a.done !== b.done) return a.done ? 1 : -1;
    return (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt);
  });
}
