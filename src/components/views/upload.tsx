"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Pair } from "@/lib/books";
import { formatGbp, parseMoneyInput } from "@/lib/format";
import { depopFromVinted } from "@/lib/pricing";
import {
  authenticityTrailing,
  CATEGORIES,
  CONDITIONS,
  GENDERS,
  listingIssues,
  MAX_PHOTOS,
  missingAuthenticity,
  moveAuthenticityToEnd,
  PHOTO_ROLES,
  titleFromItem,
  ukSizeOptions,
  type PhotoRole,
} from "@/lib/upload";
import { preparePhoto } from "@/lib/prepare-photo";
import { sendPreparedPhoto } from "@/lib/send-photo";
import { useBooks } from "../books-context";
import { Icon } from "../icons";
import { useToast } from "../toast";
import { Button, Field, inputClass, StatusPill } from "../ui";

type PhotoState = "ready" | "uploading" | "done" | "error";
type Draft = { id: string; url: string; blob: Blob; role: PhotoRole; state: PhotoState; error: string };

const SIZES = ukSizeOptions();

export function UploadView() {
  const { data, error: booksError } = useBooks();
  const toast = useToast();
  const pairs = useMemo(
    () =>
      (data?.books.pairs || [])
        .filter((pair) => pair.statusClass !== "sold" && pair.statusClass !== "pending" && pair.statusClass !== "other")
        .sort((a, b) => (a.statusClass === b.statusClass ? a.sku.localeCompare(b.sku) : a.statusClass === "notListed" ? -1 : 1)),
    [data],
  );
  const [sku, setSku] = useState("");
  const [picker, setPicker] = useState("");
  const [openPicker, setOpenPicker] = useState(false);
  const [title, setTitle] = useState("");
  const [price, setPrice] = useState("");
  const [size, setSize] = useState("");
  const [gender, setGender] = useState("");
  const [condition, setCondition] = useState("");
  const [flaws, setFlaws] = useState("");
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>("Trainers");
  const [botNote, setBotNote] = useState("");
  const [platforms, setPlatforms] = useState({ Vinted: true, Depop: true, eBay: false });
  const [photos, setPhotos] = useState<Draft[]>([]);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ demo: boolean; folders: { label: string; name: string; url: string }[] } | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const drag = useRef<number | null>(null);
  const prefilled = useRef(false);
  const resumeRef = useRef<{ token: string; key: string; nextIndex: number } | null>(null);

  useEffect(() => {
    if (prefilled.current || !pairs.length) return;
    const wanted = new URLSearchParams(window.location.search).get("sku");
    if (!wanted) return;
    const pair = pairs.find((item) => item.sku === wanted);
    if (!pair) return;
    prefilled.current = true;
    setSku(pair.sku);
    setTitle(titleFromItem(pair.item, pair.size));
    setSize(SIZES.includes(pair.size) ? pair.size : "");
    setGender(GENDERS.includes(pair.gender as (typeof GENDERS)[number]) ? pair.gender : "");
  }, [pairs]);

  const selected = pairs.find((pair) => pair.sku === sku) || null;
  const vinted = parseMoneyInput(price);
  const depop = vinted ? depopFromVinted(vinted) : null;
  const roles = photos.map((photo) => photo.role);
  const missing = missingAuthenticity(roles);
  const trailing = authenticityTrailing(roles);

  function choose(pair: Pair) {
    setSku(pair.sku);
    setTitle(titleFromItem(pair.item, pair.size));
    setSize(SIZES.includes(pair.size) ? pair.size : "");
    setGender(GENDERS.includes(pair.gender as (typeof GENDERS)[number]) ? pair.gender : "");
    setOpenPicker(false);
    setPicker("");
  }

  function markPhoto(id: string, state: PhotoState, error = "") {
    setPhotos((current) => current.map((photo) => (photo.id === id ? { ...photo, state, error } : photo)));
  }

  async function addFiles(files: FileList | File[]) {
    const list = Array.from(files).slice(0, MAX_PHOTOS - photos.length);
    const next: Draft[] = [];
    const problems: string[] = [];
    for (const file of list) {
      try {
        const blob = await preparePhoto(file);
        next.push({ id: crypto.randomUUID(), url: URL.createObjectURL(blob), blob, role: "", state: "ready", error: "" });
      } catch (err) {
        problems.push(err instanceof Error ? err.message : `Could not read ${file.name || "that photo"}.`);
      }
    }
    if (problems.length) setErrors(problems);
    setPhotos((current) => [...current, ...next].slice(0, MAX_PHOTOS));
  }

  function setRole(id: string, role: PhotoRole) {
    setPhotos((current) =>
      current.map((photo) => {
        if (photo.id === id) return { ...photo, role };
        if (role && photo.role === role) return { ...photo, role: "" };
        return photo;
      }),
    );
  }

  function move(index: number, dir: -1 | 1) {
    setPhotos((current) => {
      const next = [...current];
      const target = index + dir;
      if (target < 0 || target >= next.length) return current;
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return next;
    });
  }

  function uploadKey(ordered: Draft[]) {
    return JSON.stringify({
      sku: selected?.sku,
      title: title.trim(),
      price: vinted,
      size,
      gender,
      condition,
      flaws,
      category,
      botNote,
      platforms,
      photos: ordered.map((photo) => ({ id: photo.id, role: photo.role })),
    });
  }

  async function readJson(res: Response): Promise<{ error?: string; [key: string]: unknown }> {
    const text = await res.text();
    try {
      return JSON.parse(text) as { error?: string };
    } catch {
      if (res.status === 413) return { error: "That photo is too large to send through the server (413). Your photos are still selected." };
      if (res.status === 504 || res.status === 408) return { error: "The upload timed out. Your photos are still selected. Send again to continue." };
      return { error: text.trim().slice(0, 180) || `The upload failed (${res.status}). Your photos are still selected.` };
    }
  }

  async function submit() {
    const problems = listingIssues({
      hasPair: Boolean(selected),
      title,
      price: vinted,
      size,
      gender,
      condition,
      platformCount: Number(platforms.Vinted) + Number(platforms.Depop) + Number(platforms.eBay),
      photoCount: photos.length,
    });
    setErrors(problems);
    if (problems.length || !selected || !vinted) return;

    const ordered = moveAuthenticityToEnd(photos).map((photo) => ({ ...photo, state: "ready" as const, error: "" }));
    setPhotos(ordered);
    const key = uploadKey(ordered);
    setBusy(true);
    setDone(null);
    setErrors([]);
    let activeId = "";
    try {
      let token = resumeRef.current?.key === key ? resumeRef.current.token : "";
      let nextIndex = resumeRef.current?.key === key ? resumeRef.current.nextIndex : 0;
      let startedFolders: { label: string; name: string; url: string }[] = [];
      if (!token) {
        setStatus("Opening the Drive folders");
        setProgress(8);
        const start = await fetch("/api/upload/start", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sku: selected.sku,
            title: title.trim(),
            price: String(vinted),
            size,
            gender,
            condition,
            conditionNote: flaws,
            category,
            platforms: Object.entries(platforms).filter(([, on]) => on).map(([name]) => name),
            botNote,
            photoCount: ordered.length,
            photoRoles: ordered.map((photo) => photo.role),
            rowNumber: selected.rowNumber,
            item: selected.item,
          }),
        });
        const started = await readJson(start);
        if (!start.ok) throw new Error(started.error || "Could not start the upload.");
        token = String(started.token || "");
        if (!token) throw new Error("Could not start the upload.");
        startedFolders = (started.folders as { label: string; name: string; url: string }[]) || [];
        nextIndex = 0;
        resumeRef.current = { token, key, nextIndex: 0 };
      } else if (nextIndex > 0 && nextIndex < ordered.length) {
        setStatus("Sending the remaining photos");
      }
      for (let index = nextIndex; index < ordered.length; index += 1) {
        const photo = ordered[index];
        activeId = photo.id;
        markPhoto(photo.id, "uploading");
        setStatus(`Uploading ${String(index + 1).padStart(2, "0")}.jpg`);
        setProgress(10 + Math.round((index / ordered.length) * 80));
        const sent = await sendPreparedPhoto({ token, index: index + 1, blob: photo.blob });
        token = sent.token;
        markPhoto(photo.id, "done");
        resumeRef.current = { token, key, nextIndex: index + 1 };
      }
      setStatus("Writing details");
      setProgress(92);
      const finish = await fetch("/api/upload/finish", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      const finished = await readJson(finish);
      if (!finish.ok) throw new Error(finished.error || "Could not finish the upload.");
      resumeRef.current = null;
      setProgress(100);
      setStatus("");
      const folders = (finished.folders as { label: string; name: string; url: string }[]) || startedFolders;
      setDone({ demo: Boolean(finished.demo), folders });
      toast.push(finished.demo ? "Sample send. Nothing was written to Drive." : "Photos are in Drive.");
    } catch (err) {
      const message = err instanceof Error ? err.message : "Upload failed.";
      const withKeep = /still selected/i.test(message) ? message : `${message} Your photos are still selected.`;
      if (activeId) markPhoto(activeId, "error", withKeep);
      setErrors([withKeep]);
      setStatus("");
      setProgress(0);
      toast.push(withKeep, "bad");
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    photos.forEach((photo) => URL.revokeObjectURL(photo.url));
    setPhotos([]);
    setDone(null);
    setProgress(0);
    setPrice("");
    setFlaws("");
    setErrors([]);
    resumeRef.current = null;
  }

  const filtered = pairs.filter((pair) => `${pair.sku} ${pair.item}`.toLowerCase().includes(picker.trim().toLowerCase()));

  return (
    <div className="mx-auto grid w-full max-w-[1120px] gap-4 px-4 py-5 md:px-8 md:py-8 xl:grid-cols-[1fr_380px]">
      <div className="flex flex-col gap-4">
        <section className="lift rounded-[22px] border border-line bg-surface p-5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-accent">Step 1 · Pair</p>
          <h1 className="mt-1 text-lg font-semibold tracking-tight">Photo upload</h1>
          <p className="mt-1 text-sm text-muted">Vinted and Depop are on. eBay stays off until you turn it back on. Sold pairs and pairs still in transit are hidden.</p>
          <div className="mt-5">
            <Field label="Pair">
              <button type="button" onClick={() => setOpenPicker((value) => !value)} className={`${inputClass} flex items-center justify-between text-left`}>
                <span className={selected ? "text-ink" : "text-muted"}>{selected ? `${selected.sku} · ${selected.item}` : "Choose an on-hand pair"}</span>
                <Icon name="chevron" className="h-4 w-4 text-muted" />
              </button>
            </Field>
            {openPicker ? (
              <div className="mt-2 rounded-xl border border-line bg-surface p-2">
                <input autoFocus value={picker} onChange={(event) => setPicker(event.target.value)} placeholder="Search SKU or name" className={inputClass} />
                <div className="mt-2 max-h-64 overflow-y-auto">
                  {filtered.map((pair) => (
                    <button key={pair.sku} type="button" onClick={() => choose(pair)} className="flex w-full items-center justify-between gap-3 rounded-lg px-2 py-2 text-left hover:bg-surface-2">
                      <span>
                        <span className="block text-sm">{pair.item}</span>
                        <span className="num text-xs text-muted">{pair.sku} · {formatGbp(pair.cost)}</span>
                      </span>
                      <StatusPill statusClass={pair.statusClass} />
                    </button>
                  ))}
                  {filtered.length === 0 ? <p className="px-2 py-4 text-sm text-muted">No on-hand pairs match.</p> : null}
                </div>
              </div>
            ) : null}
          </div>
          <p className="mt-6 text-[11px] font-semibold uppercase tracking-[0.16em] text-accent">Step 2 · Price</p>
          <div className="mt-3 grid gap-4 md:grid-cols-2">
            <Field label="Title">
              <input value={title} onChange={(event) => setTitle(event.target.value)} className={inputClass} />
            </Field>
            <Field label="Vinted price" hint="Depop follows automatically.">
              <div className="flex gap-2">
                <div className="relative min-w-0 flex-1">
                  <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted">£</span>
                  <input inputMode="decimal" value={price} onChange={(event) => setPrice(event.target.value)} className={`${inputClass} num pl-8`} placeholder="0" />
                </div>
                <div className={`flex h-11 shrink-0 items-center gap-2 rounded-full px-3 ${depop == null ? "bg-surface-2 text-muted" : "bg-accent-soft text-accent"}`}>
                  <span className="text-[10px] font-semibold uppercase tracking-[0.12em]">Depop</span>
                  <span className="num text-sm font-semibold">{depop == null ? "—" : formatGbp(depop)}</span>
                </div>
              </div>
            </Field>
          </div>
          <p className="mt-6 text-[11px] font-semibold uppercase tracking-[0.16em] text-accent">Step 3 · Details</p>
          <div className="mt-3 grid gap-4 md:grid-cols-2">
            <Field label="Size">
              <select value={size} onChange={(event) => setSize(event.target.value)} className={inputClass}>
                <option value="">Choose</option>
                {SIZES.map((option) => <option key={option}>{option}</option>)}
              </select>
            </Field>
            <Field label="Gender">
              <select value={gender} onChange={(event) => setGender(event.target.value)} className={inputClass}>
                <option value="">Choose</option>
                {GENDERS.map((option) => <option key={option}>{option}</option>)}
              </select>
            </Field>
          </div>
          <div className="mt-4">
            <div className="mb-1.5 text-[11px] font-medium uppercase tracking-[0.14em] text-muted">Condition</div>
            <div className="flex flex-wrap gap-1.5">
              {CONDITIONS.map((option) => (
                <button key={option} type="button" onClick={() => setCondition(option)} className={`h-10 rounded-full px-3.5 text-[13px] font-medium ${condition === option ? "bg-ink text-bg" : "border border-line text-soft"}`}>{option}</button>
              ))}
            </div>
          </div>
          <div className="mt-4">
            <Field label="Flaws / notes">
              <textarea value={flaws} onChange={(event) => setFlaws(event.target.value)} className="min-h-24 w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm outline-none focus:border-ink" />
            </Field>
          </div>
          <p className="mt-6 text-[11px] font-semibold uppercase tracking-[0.16em] text-accent">Step 4 · Platforms</p>
          <div className="mt-3">
            <div className="mb-1.5 text-[11px] font-medium uppercase tracking-[0.14em] text-muted">Where it will be listed</div>
            <div className="grid gap-2 sm:grid-cols-3">
              <Toggle label="Vinted" on={platforms.Vinted} onClick={() => setPlatforms((current) => ({ ...current, Vinted: !current.Vinted }))} />
              <Toggle label="Depop" on={platforms.Depop} onClick={() => setPlatforms((current) => ({ ...current, Depop: !current.Depop }))} />
              <Toggle label="eBay" hint="Paused" on={platforms.eBay} onClick={() => setPlatforms((current) => ({ ...current, eBay: !current.eBay }))} />
            </div>
          </div>
          <details className="mt-4 text-sm">
            <summary className="cursor-pointer text-muted">Category and note for the bot</summary>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {CATEGORIES.map((option) => (
                <button key={option} type="button" onClick={() => setCategory(option)} className={`h-8 rounded-full px-3 text-xs ${category === option ? "bg-ink text-bg" : "border border-line"}`}>{option}</button>
              ))}
            </div>
            <textarea value={botNote} onChange={(event) => setBotNote(event.target.value)} placeholder="Optional note for the listing bot" className="mt-3 min-h-20 w-full rounded-lg border border-line px-3 py-2 text-sm outline-none focus:border-ink" />
          </details>
        </section>
        {booksError && !data ? <p className="rounded-xl border border-bad/30 bg-bad-soft px-4 py-3 text-sm text-bad">{booksError}</p> : null}
        {errors.length ? (
          <ul role="alert" className="rounded-xl border border-bad/30 bg-bad-soft px-4 py-3 text-sm text-bad">
            {errors.map((error) => <li key={error}>{error}</li>)}
          </ul>
        ) : null}
        <div className="lift rounded-[22px] border border-line bg-surface p-3">
          {busy || progress > 0 ? (
            <div className="mb-3">
              <div className="mb-1 flex justify-between text-xs text-muted"><span>{status || "Done"}</span><span className="num">{progress}%</span></div>
              <div className="h-1.5 overflow-hidden rounded-full bg-surface-2"><div className="h-full bg-accent" style={{ width: `${progress}%` }} /></div>
            </div>
          ) : null}
          <div className="flex gap-2">
            <Button onClick={() => void submit()} disabled={busy} className="flex-1">{busy ? "Sending…" : errors.length ? "Try again" : "Send photos"}</Button>
            <Button variant="secondary" onClick={reset} disabled={busy}>Clear</Button>
          </div>
        </div>
        {done ? (
          <section className="lift rounded-[22px] border border-line bg-surface p-5">
            <h2 className="font-semibold">{done.demo ? "Sample send" : "In Drive"}</h2>
            <p className="mt-1 text-sm text-muted">{done.demo ? "Google Drive is not configured, so nothing was uploaded." : "details.json and details.txt are in each folder. The Posted folder was not touched."}</p>
            <ul className="mt-3 space-y-2 text-sm">
              {done.folders.map((folder) => (
                <li key={folder.label}>
                  <span className="text-muted">{folder.label}</span>
                  <div className="font-medium">{folder.name}</div>
                  {folder.url ? <a className="text-accent" href={folder.url} target="_blank" rel="noreferrer">Open folder</a> : null}
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>

      <aside
        className="lift rounded-[22px] border border-line bg-surface p-4"
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          if (event.dataTransfer.files?.length) void addFiles(event.dataTransfer.files);
        }}
      >
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-accent">Step 5 · Photos</p>
        <label
          className="mt-3 flex cursor-pointer flex-col items-center rounded-2xl border border-dashed border-line-strong bg-bg px-4 py-8 text-center hover:border-ink"
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-surface text-ink">
            <Icon name="upload" className="h-5 w-5" />
          </span>
          <span className="mt-3 text-sm font-medium">Drop photos here</span>
          <span className="mt-1 text-xs text-muted">or click to choose from your camera roll</span>
          <input type="file" accept="image/*" multiple className="hidden" onChange={(event) => {
            if (event.target.files) void addFiles(event.target.files);
            event.target.value = "";
          }} />
        </label>
        <div className="mt-3 rounded-xl border border-line bg-bg p-3">
          <div className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted">Shot guide</div>
          <p className="mt-1 text-xs leading-5 text-muted">Optional. Send whatever you already have. Outsole, insole, and size label are useful at the end of the set, and they never hold a send back.</p>
          <ul className="mt-3 space-y-2">
            {["Outsole", "Insole", "Size label"].map((label) => {
              const have = !missing.includes(label);
              return (
                <li key={label} className="flex items-center gap-2 text-sm">
                  <span className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold ${have ? "bg-accent text-bg" : "border border-line-strong text-transparent"}`}>✓</span>
                  <span className={have ? "text-ink" : "text-muted"}>{label}</span>
                </li>
              );
            })}
          </ul>
          {!trailing && photos.some((photo) => photo.role) ? <p className="mt-2 text-xs text-muted">Authenticity shots usually close the set. You can still send.</p> : null}
          <button type="button" className="mt-3 text-xs text-ink underline" onClick={() => setPhotos((current) => moveAuthenticityToEnd(current))}>Move authenticity shots to the end</button>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          {photos.map((photo, index) => (
            <div
              key={photo.id}
              draggable
              onDragStart={() => { drag.current = index; }}
              onDragOver={(event) => event.preventDefault()}
              onDrop={() => {
                const from = drag.current;
                if (from == null || from === index) return;
                setPhotos((current) => {
                  const next = [...current];
                  const [item] = next.splice(from, 1);
                  next.splice(index, 0, item);
                  return next;
                });
                drag.current = null;
              }}
              className="overflow-hidden rounded-xl border border-line"
            >
              {/* Local blob previews cannot go through next/image. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={photo.url} alt="" className="aspect-square w-full object-cover" />
              <div className="space-y-1 p-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="num text-[11px] text-muted">{String(index + 1).padStart(2, "0")}.jpg</div>
                  <PhotoStateLabel photo={photo} />
                </div>
                <select value={photo.role} onChange={(event) => setRole(photo.id, event.target.value as PhotoRole)} className="h-8 w-full rounded-md border border-line bg-surface px-1 text-xs">
                  {PHOTO_ROLES.map((role) => <option key={role.id || "none"} value={role.id}>{role.label}</option>)}
                </select>
                <div className="flex gap-1">
                  <button type="button" aria-label="Move earlier" onClick={() => move(index, -1)} className="h-7 flex-1 rounded-md border border-line text-xs">Up</button>
                  <button type="button" aria-label="Move later" onClick={() => move(index, 1)} className="h-7 flex-1 rounded-md border border-line text-xs">Down</button>
                  <button type="button" aria-label="Remove photo" onClick={() => {
                    URL.revokeObjectURL(photo.url);
                    setPhotos((current) => current.filter((item) => item.id !== photo.id));
                  }} className="h-7 rounded-md border border-line px-2 text-xs text-bad">✕</button>
                </div>
              </div>
            </div>
          ))}
        </div>
        {photos.length === 0 ? <p className="mt-6 text-center text-sm text-muted">No photos yet. Each shot is compressed before it is sent, and a failed send keeps the set.</p> : null}
      </aside>
    </div>
  );
}

function PhotoStateLabel({ photo }: { photo: Draft }) {
  if (photo.state === "uploading") return <span className="text-[11px] font-medium text-accent">Sending</span>;
  if (photo.state === "done") return <span className="text-[11px] font-medium text-accent">Sent</span>;
  if (photo.state === "error") return <span className="text-[11px] font-medium text-bad">Failed</span>;
  return <span className="num text-[11px] text-muted">{Math.max(1, Math.round(photo.blob.size / 1024))} KB</span>;
}

function Toggle({ label, hint, on, onClick }: { label: string; hint?: string; on: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className={`flex items-center justify-between rounded-xl border px-3 py-3 text-left ${on ? "border-ink bg-ink text-bg" : "border-line"}`}>
      <span>
        <span className="block text-sm font-medium">{label}</span>
        {hint ? <span className={`block text-[11px] ${on ? "text-bg/70" : "text-muted"}`}>{hint}</span> : null}
      </span>
      <span className={`h-5 w-9 rounded-full p-0.5 ${on ? "bg-bg/30" : "bg-surface-2"}`}>
        <span className={`block h-4 w-4 rounded-full bg-surface ${on ? "translate-x-4" : ""}`} />
      </span>
    </button>
  );
}

