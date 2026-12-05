"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { demoNotes } from "@/lib/demo";
import { NOTE_CATEGORIES, NOTES_STORAGE_KEY, sortNotes, type Note, type NoteCategory } from "@/lib/notes";
import { useBooks } from "../books-context";
import { Icon } from "../icons";
import { useToast } from "../toast";
import { Bone, Button, cn, inputClass, PageIntro } from "../ui";

const KEY = NOTES_STORAGE_KEY;

export function NotesView() {
  const books = useBooks();
  const params = useSearchParams();
  const toast = useToast();
  const [notes, setNotes] = useState<Note[] | null>(null);
  const [source, setSource] = useState<"live" | "demo" | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [filter, setFilter] = useState<string>("All");
  const [query, setQuery] = useState("");
  const [saving, setSaving] = useState<"idle" | "saving" | "saved">("idle");
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const booksLoaded = Boolean(books.data);
  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const cached = localStorage.getItem(KEY);
        if (cached && !booksLoaded) {
          const parsed = JSON.parse(cached) as { source: "live" | "demo"; notes: Note[] };
          if (!cancelled && parsed.source === "demo") {
            setNotes(sortNotes(parsed.notes));
            setSource("demo");
          }
        }
      } catch {
        /* ignore */
      }
      const res = await fetch("/api/notes", { cache: "no-store" });
      if (res.status === 401) {
        window.location.href = "/login";
        return;
      }
      const body = await res.json();
      if (!res.ok) {
        if (!cancelled) setError(body.error || "Notes could not be loaded.");
        return;
      }
      if (cancelled) return;
      if (body.source === "demo") {
        const stored = localStorage.getItem(KEY);
        if (stored) {
          const parsed = JSON.parse(stored) as Note[];
          setNotes(sortNotes(parsed));
        } else {
          const seed = demoNotes(body.today || new Date().toISOString().slice(0, 10));
          setNotes(sortNotes(seed));
          localStorage.setItem(KEY, JSON.stringify(seed));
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
    // One read per visit. Refreshing the books must not read the Notes sheet again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const composed = useRef(false);
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current || !notes?.length || params.get("compose") === "1") return;
    if (window.matchMedia("(min-width: 768px)").matches) {
      opened.current = true;
      setSelected(notes[0].id);
    }
  }, [notes, params]);
  useEffect(() => {
    if (composed.current || params.get("compose") !== "1" || !notes) return;
    composed.current = true;
    const now = new Date().toISOString();
    const note: Note = {
      id: crypto.randomUUID(),
      body: "",
      category: "General",
      pinned: false,
      done: false,
      createdAt: now,
      updatedAt: now,
    };
    setSelected(note.id);
    void persist([note, ...notes], notes);
    // persist is recreated each render; the ref makes this run once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params, notes]);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return (notes || []).filter((note) => {
      if (filter === "Open" && note.done) return false;
      if (filter === "Done" && !note.done) return false;
      if (NOTE_CATEGORIES.includes(filter as NoteCategory) && note.category !== filter) return false;
      if (needle && !note.body.toLowerCase().includes(needle)) return false;
      return true;
    });
  }, [notes, filter, query]);

  const current = notes?.find((note) => note.id === selected) || null;

  async function persist(next: Note[], previous: Note[]) {
    setNotes(sortNotes(next));
    setSaving("saving");
    if (source !== "live") {
      localStorage.setItem(KEY, JSON.stringify(next));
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
      toast.push(body.error || "The note was not saved.", "bad");
      return;
    }
    setSaving("saved");
  }

  function createNote() {
    const now = new Date().toISOString();
    const note: Note = {
      id: crypto.randomUUID(),
      body: "",
      category: "General",
      pinned: false,
      done: false,
      createdAt: now,
      updatedAt: now,
    };
    const previous = notes || [];
    setSelected(note.id);
    setConfirmDelete(false);
    void persist([note, ...previous], previous);
  }

  function patch(id: string, partial: Partial<Note>, immediate = true) {
    if (!notes) return;
    const previous = notes;
    const next = notes.map((note) =>
      note.id === id ? { ...note, ...partial, updatedAt: new Date().toISOString() } : note,
    );
    setNotes(sortNotes(next));
    if (immediate) void persist(next, previous);
    else if (source !== "live") localStorage.setItem(KEY, JSON.stringify(next));
  }

  return (
    <div className="mx-auto grid w-full min-w-0 max-w-[1120px] md:min-h-[calc(100dvh-56px)] md:grid-cols-[340px_1fr] md:px-8 md:py-6">
      <section className={cn("min-w-0 border-line md:rounded-l-2xl md:border md:bg-surface", current ? "hidden md:block" : "block")}>
        <div className="flex items-end justify-between gap-2 px-4 py-4">
          <PageIntro title="Notes" />
          <Button onClick={createNote} className="h-10"><Icon name="plus" /> New</Button>
        </div>
        <div className="min-w-0 px-4">
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search notes" className={inputClass} />
          <div className="mt-3 flex flex-wrap gap-1.5 pb-3">
            {["All", "Open", "Done", ...NOTE_CATEGORIES].map((item) => (
              <button key={item} type="button" onClick={() => setFilter(item)} className={cn("h-9 shrink-0 rounded-full px-3 text-xs font-medium", filter === item ? "bg-ink text-bg" : "border border-line text-muted")}>
                {item}
              </button>
            ))}
          </div>
        </div>
        <div className="max-h-[calc(100dvh-340px)] overflow-y-auto border-t border-line md:max-h-[calc(100dvh-220px)]">
          {error ? <p className="px-4 py-6 text-sm text-bad">{error}</p> : null}
          {!notes && !error ? (
            <div className="space-y-2 px-4 py-4">
              <Bone className="h-14" />
              <Bone className="h-14" />
              <Bone className="h-14" />
            </div>
          ) : null}
          {notes && visible.length === 0 ? <p className="px-4 py-8 text-sm text-muted">No notes in this view.</p> : null}
          {visible.map((note) => {
            const title = note.body.trim().split("\n")[0] || "Empty note";
            return (
              <button
                key={note.id}
                type="button"
                onClick={() => { setSelected(note.id); setConfirmDelete(false); }}
                className={cn("block w-full min-w-0 border-b border-line px-4 py-3 text-left", selected === note.id ? "bg-surface-2" : "hover:bg-bg")}
              >
                <span className="flex min-w-0 items-center gap-2">
                  {note.pinned ? <Icon name="pin" className="h-3.5 w-3.5 shrink-0 text-muted" /> : null}
                  <span className={cn("min-w-0 flex-1 truncate text-sm", note.done ? "text-muted line-through" : "text-ink")}>{title}</span>
                </span>
                <span className="mt-1 block text-[11px] uppercase tracking-[0.12em] text-muted">{note.category}</span>
              </button>
            );
          })}
        </div>
      </section>
      <section className={cn("min-w-0 border-line bg-surface md:rounded-r-2xl md:border md:border-l-0", current ? "block" : "hidden md:flex")}>
        {!current ? (
          <div className="flex flex-1 flex-col items-center justify-center px-6 py-20 text-center">
            <h2 className="text-lg font-semibold">A quiet place for the work</h2>
            <p className="mt-2 max-w-sm text-sm text-muted">App ideas, sourcing runs, and operations. Notes stay in the WW Bookkeeping sheet.</p>
            <Button className="mt-5" onClick={createNote}>New note</Button>
          </div>
        ) : (
          <div className="flex min-h-[70vh] flex-col">
            <div className="border-b border-line px-4 py-3 md:px-6">
            <div className="mb-2 text-xs text-muted">{noteStamp(current.updatedAt || current.createdAt)}{saving === "saving" ? " · Saving…" : saving === "saved" ? " · Saved" : ""}</div>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" className="text-sm text-muted md:hidden" onClick={() => setSelected(null)}>Back</button>
              <div className="flex flex-wrap gap-1">
                {NOTE_CATEGORIES.map((category) => (
                  <button key={category} type="button" onClick={() => patch(current.id, { category })} className={cn("h-9 rounded-full px-3 text-xs font-medium", current.category === category ? "bg-ink text-bg" : "border border-line text-muted")}>
                    {category}
                  </button>
                ))}
              </div>
              <div className="ml-auto flex items-center gap-1">
                <button type="button" aria-label="Pin note" onClick={() => patch(current.id, { pinned: !current.pinned })} className={cn("inline-flex h-8 w-8 items-center justify-center rounded-lg border border-line", current.pinned ? "bg-ink text-bg" : "")}>
                  <Icon name="pin" />
                </button>
                <button type="button" aria-label="Mark done" onClick={() => patch(current.id, { done: !current.done })} className={cn("inline-flex h-8 w-8 items-center justify-center rounded-lg border border-line", current.done ? "bg-accent text-bg" : "")}>
                  <Icon name="check" />
                </button>
                {confirmDelete ? (
                  <button type="button" className="h-8 rounded-lg bg-bad px-2 text-xs text-white" onClick={() => {
                    const previous = notes || [];
                    const next = previous.filter((note) => note.id !== current.id);
                    setSelected(null);
                    setConfirmDelete(false);
                    void persist(next, previous);
                    toast.push("Note deleted");
                  }}>Confirm</button>
                ) : (
                  <button type="button" className="h-8 rounded-lg border border-line px-2 text-xs text-bad" onClick={() => setConfirmDelete(true)}>Delete</button>
                )}
              </div>
            </div>
            </div>
            <textarea
              value={current.body}
              onChange={(event) => {
                const body = event.target.value;
                patch(current.id, { body }, false);
                window.clearTimeout((patch as unknown as { timer?: number }).timer);
              }}
              onBlur={(event) => {
                if (!notes) return;
                const previous = notes.map((note) => note.id === current.id ? { ...current, body: current.body } : note);
                const next = notes.map((note) => note.id === current.id ? { ...note, body: event.target.value, updatedAt: new Date().toISOString() } : note);
                void persist(next, previous);
              }}
              placeholder="Write a note…"
              className="min-h-[50vh] flex-1 resize-none bg-transparent px-4 py-5 text-[15px] leading-7 outline-none md:px-6"
            />
          </div>
        )}
      </section>
    </div>
  );
}

function noteStamp(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Not saved yet";
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}
