import type { Note } from './types';

export const NOTE_HEADERS = ['ID', 'CREATED', 'UPDATED', 'CATEGORY', 'TEXT', 'DONE'] as const;
export const NOTE_CATEGORIES = ['General', 'Sourcing', 'App improvements'] as const;

function norm(value: unknown): string {
  return String(value ?? '').replace(/\u00a0/g, ' ').trim().toLowerCase();
}

function findHeader(rows: string[][]): { rowIndex: number; columns: Record<string, number> } | null {
  const aliases: Record<string, string[]> = {
    id: ['id', 'note id'],
    created: ['created', 'created at'],
    updated: ['updated', 'updated at'],
    category: ['category'],
    text: ['text', 'note', 'notes'],
    done: ['done', 'checked'],
  };
  const limit = Math.min(rows.length, 5);
  for (let r = 0; r < limit; r += 1) {
    const row = rows[r] || [];
    const columns: Record<string, number> = {};
    for (const [key, names] of Object.entries(aliases)) {
      const idx = row.findIndex((cell) => names.includes(norm(cell)));
      if (idx !== -1) columns[key] = idx;
    }
    if (columns.text != null && columns.id != null) return { rowIndex: r, columns };
  }
  return null;
}

function isDone(value: string): boolean {
  const text = value.trim().toLowerCase();
  return text === 'true' || text === 'yes' || text === 'y' || text === '1' || text === 'x';
}

export function parseNotes(display: string[][]): { notes: Note[]; headerRow: number } | { error: string } {
  if (!display.length || display.every((row) => row.every((cell) => !String(cell || '').trim()))) {
    return { notes: [], headerRow: 1 };
  }
  const found = findHeader(display);
  if (!found) {
    return {
      error: 'A Notes tab exists but row 1 is not the Wearwhile notes header (ID, CREATED, UPDATED, CATEGORY, TEXT, DONE). Rename that tab or set those headers, and Wearwhile will use it.',
    };
  }
  const notes: Note[] = [];
  for (let r = found.rowIndex + 1; r < display.length; r += 1) {
    const row = display[r] || [];
    const text = String(row[found.columns.text] || '').trim();
    const id = String(row[found.columns.id] ?? '').trim();
    if (!text && !id) continue;
    notes.push({
      id: id || `row-${r + 1}`,
      created: found.columns.created != null ? String(row[found.columns.created] || '').trim() : '',
      updated: found.columns.updated != null ? String(row[found.columns.updated] || '').trim() : '',
      category: found.columns.category != null ? String(row[found.columns.category] || '').trim() || 'General' : 'General',
      text,
      done: found.columns.done != null ? isDone(String(row[found.columns.done] || '')) : false,
      rowNumber: r + 1,
    });
  }
  notes.sort((a, b) => (a.created < b.created ? 1 : a.created > b.created ? -1 : 0));
  return { notes, headerRow: found.rowIndex + 1 };
}

export function cleanNoteDraft(input: { text?: string; category?: string }): { error: string } | { text: string; category: string } {
  const text = String(input.text || '').trim();
  const category = String(input.category || 'General').trim() || 'General';
  if (!text) return { error: 'Write a note first.' };
  if (text.length > 2000) return { error: 'Keep the note under 2,000 characters.' };
  if (category.length > 40) return { error: 'Category is too long.' };
  return { text, category };
}
