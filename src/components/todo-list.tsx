"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { demoNotes } from "@/lib/demo";
import { NOTES_STORAGE_KEY, sortNotes, type Note } from "@/lib/notes";
import { Icon } from "./icons";
import { cn } from "./ui";

type Source = "live" | "demo";

export function TodoList() {
  const [notes, setNotes] = useState<Note[] | null>(null);
  const [source, setSource] = useState<Source | null>(null);
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const [showDone, setShowDone] = useState(false);
  const [saving, setSaving] = useState<"idle" | "saving" | "saved">("idle");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const cached = localStorage.getItem(NOTES_STORAGE_KEY);
        if (cached) {
          const parsed = JSON.parse(cached) as Note[] | { source?: Source; notes?: Note[] };
          const list = Array.isArray(parsed) ? parsed : parsed.notes;
          if (!cancelled && Array.isArray(list) && list.length) setNotes(sortNotes(list));
        }
      } catch {
        /* ignore a bad cache */
      }
      const res = await fetch("/api/notes", { cache: "no-store" });
      if (res.status === 401) {
        window.location.href = "/login";
        return;
      }
      const body = await res.json();
      if (!res.ok) {
        if (!cancelled) setError(body.error || "The to-do list could not be loaded.");
        return;
      }
      if (cancelled) return;
      if (body.source === "demo") {
        const stored = localStorage.getItem(NOTES_STORAGE_KEY);
        if (stored) {
          const parsed = JSON.parse(stored) as Note[];
          setNotes(sortNotes(Array.isArray(parsed) ? parsed : []));
        } else {
          const seed = demoNotes(body.today || new Date().toISOString().slice(0, 10));
          setNotes(sortNotes(seed));
          localStorage.setItem(NOTES_STORAGE_KEY, JSON.stringify(seed));
        }
        setSource("demo");
      } else {
        setNotes(sortNotes(body.notes || []));
        setSource("live");
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const open = useMemo(() => (notes || []).filter((note) => !note.done && note.body.trim()), [notes]);
  const done = useMemo(() => (notes || []).filter((note) => note.done), [notes]);

  async function persist(next: Note[], previous: Note[]) {
    setNotes(sortNotes(next));
    setSaving("saving");
    setError(null);
    if (source !== "live") {
      localStorage.setItem(NOTES_STORAGE_KEY, JSON.stringify(next));
      setSaving("saved");
      return;
    }
    const res = await fetch("/api/notes", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ notes: next }),
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      setNotes(sortNotes(previous));
      setSaving("idle");
      setError(body.error || "That to-do was not saved.");
      return;
    }
    setSaving("saved");
  }

  function addTodo() {
    const body = draft.trim();
    if (!body || !notes) return;
    const now = new Date().toISOString();
    const note: Note = {
      id: crypto.randomUUID(),
      body,
      category: "General",
      pinned: false,
      done: false,
      createdAt: now,
      updatedAt: now,
    };
    setDraft("");
    void persist([note, ...notes], notes);
  }

  function patch(id: string, partial: Partial<Note>) {
    if (!notes) return;
    const next = notes.map((note) => (note.id === id ? { ...note, ...partial, updatedAt: new Date().toISOString() } : note));
    void persist(next, notes);
  }

  function remove(id: string) {
    if (!notes) return;
    void persist(notes.filter((note) => note.id !== id), notes);
  }

  const status = saving === "saving" ? "Saving" : saving === "saved" ? "Saved" : source === "live" ? "In the sheet" : source === "demo" ? "On this phone" : "";

  return (
    <section className="overflow-hidden rounded-[22px] border border-line bg-surface">
      <div className="flex items-end justify-between gap-3 px-4 pt-4 pb-3 md:px-5">
        <div>
          <h2 className="text-[15px] font-semibold tracking-tight">To-do</h2>
          <p className="mt-0.5 text-xs text-muted">
            {notes ? <span className="num">{open.length}</span> : "—"} open
            {status ? <span> · {status}</span> : null}
          </p>
        </div>
        <Link href="/notes" className="text-xs font-medium text-muted hover:text-ink">
          All notes
        </Link>
      </div>
      <form
        className="flex gap-2 px-4 pb-3 md:px-5"
        onSubmit={(event) => {
          event.preventDefault();
          addTodo();
        }}
      >
        <input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="Add a to-do"
          aria-label="Add a to-do"
          className="h-12 min-w-0 flex-1 rounded-xl border border-line bg-bg px-3 text-sm outline-none placeholder:text-muted focus:border-ink"
        />
        <button
          type="submit"
          disabled={!draft.trim() || !notes || !source}
          className="inline-flex h-12 items-center gap-1.5 rounded-xl bg-ink px-3.5 text-sm font-medium text-bg disabled:opacity-40"
        >
          <Icon name="plus" className="h-4 w-4" />
          Add
        </button>
      </form>
      {error ? <p className="px-4 pb-3 text-sm text-bad md:px-5">{error}</p> : null}
      {!notes && !error ? <p className="px-4 pb-5 text-sm text-muted md:px-5">Loading the list…</p> : null}
      {notes && open.length === 0 ? (
        <p className="border-t border-line px-4 py-6 text-sm text-muted md:px-5">Nothing open. Add the next thing above.</p>
      ) : null}
      <ul className="border-t border-line">
        {open.map((note) => (
          <li key={note.id} className="border-b border-line last:border-0">
            {editing === note.id ? (
              <form
                className="flex gap-2 px-4 py-3 md:px-5"
                onSubmit={(event) => {
                  event.preventDefault();
                  const body = editText.trim();
                  if (body) patch(note.id, { body });
                  setEditing(null);
                }}
              >
                <input
                  autoFocus
                  value={editText}
                  onChange={(event) => setEditText(event.target.value)}
                  aria-label="Edit to-do"
                  className="h-11 min-w-0 flex-1 rounded-xl border border-line bg-bg px-3 text-sm outline-none focus:border-ink"
                />
                <button type="submit" className="h-11 rounded-xl bg-ink px-3 text-sm font-medium text-bg">
                  Save
                </button>
              </form>
            ) : (
              <div className="flex min-h-[56px] items-start gap-3 px-4 py-3 md:px-5">
                <button
                  type="button"
                  aria-label={`Mark done: ${note.body}`}
                  onClick={() => patch(note.id, { done: true })}
                  className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-line-strong bg-bg"
                />
                <button
                  type="button"
                  onClick={() => {
                    setEditing(note.id);
                    setEditText(note.body);
                  }}
                  className="min-w-0 flex-1 pt-0.5 text-left text-[15px] leading-6 text-ink"
                >
                  {note.body}
                </button>
                <button
                  type="button"
                  aria-label={`Delete: ${note.body}`}
                  onClick={() => remove(note.id)}
                  className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-bad-soft hover:text-bad"
                >
                  <Icon name="close" className="h-4 w-4" />
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
      {done.length ? (
        <div className="border-t border-line">
          <button
            type="button"
            onClick={() => setShowDone((value) => !value)}
            className="flex min-h-12 w-full items-center justify-between px-4 text-left text-sm text-muted md:px-5"
          >
            <span>
              Done · <span className="num">{done.length}</span>
            </span>
            <span>{showDone ? "Hide" : "Show"}</span>
          </button>
          {showDone ? (
            <ul>
              {done.map((note) => (
                <li key={note.id} className="flex min-h-[52px] items-start gap-3 border-t border-line px-4 py-3 md:px-5">
                  <button
                    type="button"
                    aria-label={`Mark open: ${note.body}`}
                    onClick={() => patch(note.id, { done: false })}
                    className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent text-bg"
                  >
                    <Icon name="check" className="h-3.5 w-3.5" />
                  </button>
                  <span className={cn("min-w-0 flex-1 pt-0.5 text-[15px] leading-6 text-muted line-through")}>{note.body}</span>
                  <button
                    type="button"
                    aria-label={`Delete: ${note.body}`}
                    onClick={() => remove(note.id)}
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-bad-soft hover:text-bad"
                  >
                    <Icon name="close" className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
