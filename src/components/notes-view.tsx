'use client';

import { useEffect, useMemo, useState } from 'react';
import { DEMO_NOTES } from '@/lib/note-seed';
import { NOTE_CATEGORIES } from '@/lib/notes-model';
import type { Note } from '@/lib/types';
import { useBooks } from './providers';

const STORAGE_KEY = 'ww-notes-demo-v1';

export function NotesView() {
  const books = useBooks();
  const demo = Boolean(books.data?.demo);
  const [notes, setNotes] = useState<Note[]>([]);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [text, setText] = useState('');
  const [category, setCategory] = useState<string>('General');
  const [filter, setFilter] = useState('All');
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState('');

  useEffect(() => {
    if (!books.data) return;
    if (books.data.demo) {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) {
        try {
          setNotes(JSON.parse(saved) as Note[]);
          setReady(true);
          return;
        } catch {
          window.localStorage.removeItem(STORAGE_KEY);
        }
      }
      setNotes(DEMO_NOTES);
      setReady(true);
      return;
    }
    void (async () => {
      const response = await fetch('/api/notes', { cache: 'no-store' });
      const body = await response.json();
      if (!response.ok || body.ok === false) setError(body.error || 'Could not load notes.');
      else setNotes(body.notes || []);
      setReady(true);
    })();
  }, [books.data]);

  useEffect(() => {
    if (demo && ready) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(notes));
  }, [demo, ready, notes]);

  const categories = useMemo(() => {
    const extra = notes.map((note) => note.category).filter((item) => item && !NOTE_CATEGORIES.includes(item as (typeof NOTE_CATEGORIES)[number]));
    return ['All', ...NOTE_CATEGORIES, ...new Set(extra)];
  }, [notes]);

  const visible = notes.filter((note) => filter === 'All' || note.category === filter);

  function stamp() {
    return new Date().toISOString().slice(0, 19);
  }

  async function addNote() {
    const clean = text.trim();
    if (!clean) return;
    const optimistic: Note = { id: `tmp-${crypto.randomUUID()}`, created: stamp(), updated: stamp(), category, text: clean, done: false };
    setNotes((prev) => [optimistic, ...prev]);
    setText('');
    if (demo) return;
    const response = await fetch('/api/notes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: clean, category }) });
    const body = await response.json();
    if (!response.ok || body.ok === false) {
      setNotes((prev) => prev.filter((note) => note.id !== optimistic.id));
      setError(body.error || 'Could not save the note.');
      return;
    }
    setNotes(body.notes || []);
  }

  async function patch(id: string, change: Partial<Note>, body: Record<string, unknown>) {
    const previous = notes;
    setNotes((current) => current.map((note) => note.id === id ? { ...note, ...change, updated: stamp() } : note));
    if (demo) return;
    const response = await fetch('/api/notes', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, ...body }) });
    const payload = await response.json();
    if (!response.ok || payload.ok === false) {
      setNotes(previous);
      setError(payload.error || 'Could not update the note.');
      return;
    }
    setNotes(payload.notes || []);
  }

  async function remove(id: string) {
    const previous = notes;
    setNotes((current) => current.filter((note) => note.id !== id));
    if (demo) return;
    const response = await fetch('/api/notes', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id }) });
    const payload = await response.json();
    if (!response.ok || payload.ok === false) {
      setNotes(previous);
      setError(payload.error || 'Could not delete the note.');
      return;
    }
    setNotes(payload.notes || []);
  }

  if (!ready) return <div className="skeleton" />;

  return (
    <div>
      {demo ? <p className="note">Demo notes stay on this device. Live notes are saved to a Notes tab in WW Bookkeeping.</p> : null}
      {error ? <p className="banner bad">{error}</p> : null}
      <section className="panel">
        <h2>New note</h2>
        <div className="field">
          <label htmlFor="note-category">Category</label>
          <select id="note-category" value={category} onChange={(event) => setCategory(event.target.value)}>
            {NOTE_CATEGORIES.map((item) => <option key={item}>{item}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor="note-text">Note</label>
          <textarea id="note-text" value={text} onChange={(event) => setText(event.target.value)} placeholder="What do you want to remember?" />
        </div>
        <button className="btn-primary" type="button" onClick={() => void addNote()}>Save note</button>
      </section>
      <div className="chips" style={{ marginTop: 12 }}>
        {categories.map((item) => (
          <button key={item} className={filter === item ? 'chip-btn on' : 'chip-btn'} type="button" onClick={() => setFilter(item)}>{item}</button>
        ))}
      </div>
      {visible.length === 0 ? <p className="note">No notes in this category.</p> : null}
      {visible.map((note) => (
        <article key={note.id} className={note.done ? 'note-card done' : 'note-card'}>
          <div className="card-top">
            <span className="badge badge-listed">{note.category}</span>
            <label className="inline">
              <input type="checkbox" checked={note.done} onChange={(event) => void patch(note.id, { done: event.target.checked }, { done: event.target.checked })} />
              Done
            </label>
          </div>
          {editing === note.id ? (
            <textarea value={draft} onChange={(event) => setDraft(event.target.value)} />
          ) : <p>{note.text}</p>}
          <div className="inline">
            {editing === note.id ? (
              <button className="btn" type="button" onClick={() => { void patch(note.id, { text: draft }, { text: draft }); setEditing(null); }}>Save</button>
            ) : (
              <button className="btn" type="button" onClick={() => { setEditing(note.id); setDraft(note.text); }}>Edit</button>
            )}
            <DeleteButton onDelete={() => void remove(note.id)} />
          </div>
        </article>
      ))}
    </div>
  );
}

function DeleteButton({ onDelete }: { onDelete: () => void }) {
  const [armed, setArmed] = useState(false);
  return (
    <button className="btn" type="button" onClick={() => armed ? onDelete() : setArmed(true)}>
      {armed ? 'Confirm delete' : 'Delete'}
    </button>
  );
}
