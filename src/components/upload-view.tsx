'use client';

import { useMemo, useState } from 'react';
import { formatGbp } from '@/lib/format';
import { depopPriceFromVinted, parsePounds } from '@/lib/pricing';
import type { InventoryRow } from '@/lib/types';
import { AUTHENTICITY, CATEGORIES, CONDITIONS, GENDERS, MAX_PHOTOS, ukSizeOptions } from '@/lib/upload-plan';
import { useBooks } from './providers';

type Photo = { id: string; blob: Blob; preview: string };
type PlatformKey = 'vinted' | 'depop' | 'ebay';

const SIZES = ukSizeOptions();

export function UploadView() {
  const { data, error, loading } = useBooks();
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<InventoryRow | null>(null);
  const [title, setTitle] = useState('');
  const [price, setPrice] = useState('');
  const [size, setSize] = useState('');
  const [gender, setGender] = useState('');
  const [condition, setCondition] = useState('');
  const [category, setCategory] = useState('Trainers');
  const [flaws, setFlaws] = useState('');
  const [platforms, setPlatforms] = useState<Record<PlatformKey, boolean>>({ vinted: true, depop: true, ebay: false });
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [checks, setChecks] = useState<Record<string, boolean>>({ outsole: false, insole: false, size: false });
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState({ label: '', pct: 0 });
  const [message, setMessage] = useState('');
  const [messageKind, setMessageKind] = useState<'good' | 'bad'>('good');
  const [drag, setDrag] = useState<number | null>(null);

  const choices = useMemo(() => {
    const rows = (data?.inventory || []).filter((row) => row.statusClass !== 'sold' && !/posted/i.test(row.status));
    const q = query.trim().toLowerCase();
    return rows.filter((row) => !q || `${row.sku} ${row.item} ${row.size}`.toLowerCase().includes(q)).slice(0, 40);
  }, [data, query]);

  const vinted = parsePounds(price);
  const depop = vinted ? depopPriceFromVinted(vinted) : null;
  const readyChecks = AUTHENTICITY.every((item) => checks[item.id]);

  function choose(row: InventoryRow) {
    setPicked(row);
    setTitle(row.item);
    if (row.size && SIZES.includes(row.size)) setSize(row.size);
    if (GENDERS.includes(row.gender as (typeof GENDERS)[number])) setGender(row.gender);
  }

  async function onFiles(list: FileList | null) {
    if (!list?.length) return;
    setMessage('');
    const next = photos.slice();
    for (const file of Array.from(list)) {
      if (next.length >= MAX_PHOTOS) break;
      try {
        const blob = await compressToJpeg(file);
        next.push({ id: crypto.randomUUID(), blob, preview: URL.createObjectURL(blob) });
      } catch (err) {
        setMessageKind('bad');
        setMessage(err instanceof Error ? err.message : 'Could not read a photo.');
      }
    }
    setPhotos(next);
  }

  function move(from: number, to: number) {
    if (to < 0 || to >= photos.length || from === to) return;
    setPhotos((current) => {
      const copy = current.slice();
      const [item] = copy.splice(from, 1);
      copy.splice(to, 0, item);
      return copy;
    });
  }

  async function submit() {
    if (!picked) {
      setMessageKind('bad');
      setMessage('Pick a pair from stock.');
      return;
    }
    const selected = (Object.entries(platforms) as Array<[PlatformKey, boolean]>).filter(([, on]) => on).map(([key]) => key);
    setBusy(true);
    setMessage('');
    let token = '';
    try {
      const prepared: Blob[] = [];
      for (let i = 0; i < photos.length; i += 1) {
        setProgress({ label: `Preparing photo ${i + 1} of ${photos.length}`, pct: (i / Math.max(photos.length, 1)) * 20 });
        prepared.push(photos[i].blob);
      }
      setProgress({ label: 'Starting folders', pct: 22 });
      const start = await postJson('/api/upload/start', {
        title,
        vintedPrice: price,
        size,
        gender,
        condition,
        conditionNote: flaws,
        category,
        platforms: selected,
        photoCount: prepared.length,
        rowNumber: picked.rowNumber,
        sku: picked.sku,
        item: picked.item,
        authenticity: AUTHENTICITY.filter((item) => checks[item.id]).map((item) => item.id),
      });
      token = String(start.token || '');
      for (let i = 0; i < prepared.length; i += 1) {
        const form = new FormData();
        form.set('token', token);
        form.set('index', String(i + 1));
        form.set('photo', prepared[i], `${String(i + 1).padStart(2, '0')}.jpg`);
        await postForm('/api/upload/photo', form, (ratio) => {
          const overall = 25 + ((i + ratio) / prepared.length) * 65;
          setProgress({ label: `Uploading photo ${i + 1} of ${prepared.length}`, pct: overall });
        });
      }
      setProgress({ label: 'Writing details', pct: 94 });
      const done = await postJson('/api/upload/finish', { token });
      setMessageKind('good');
      const links = Array.isArray(done.destinations) ? done.destinations.map((item: { label?: string }) => item.label).filter(Boolean).join(' and ') : '';
      setMessage(done.demo ? 'Demo mode: nothing was saved to Drive.' : `Photos are in Drive${links ? ` (${links})` : ''}.`);
      setPhotos((current) => {
        current.forEach((photo) => URL.revokeObjectURL(photo.preview));
        return [];
      });
      setChecks({ outsole: false, insole: false, size: false });
      setProgress({ label: '', pct: 0 });
    } catch (err) {
      if (token) await postJson('/api/upload/abort', { token }).catch(() => {});
      setMessageKind('bad');
      setMessage(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setBusy(false);
    }
  }

  if (loading && !data) return <div className="skeleton" />;
  if (error && !data) return <div className="error-card"><p>{error}</p></div>;

  return (
    <form className="upload-form" onSubmit={(event) => { event.preventDefault(); void submit(); }}>
      {message ? <p className={messageKind === 'good' ? 'banner good' : 'banner bad'}>{message}</p> : null}
      <div className="field">
        <label htmlFor="sku-search">Pair on hand</label>
        <input id="sku-search" placeholder="Search SKU or name" value={query} onChange={(event) => setQuery(event.target.value)} />
      </div>
      <div className="picker">
        {choices.map((row) => (
          <button key={`${row.sku}-${row.rowNumber}`} type="button" className={picked?.rowNumber === row.rowNumber ? 'pick on' : 'pick'} onClick={() => choose(row)}>
            <strong className="sku-code">{row.sku}</strong> {row.item}
            <span className="muted" style={{ display: 'block' }}>{row.status}{row.cost != null ? ` · cost ${formatGbp(row.cost)}` : ''}</span>
          </button>
        ))}
      </div>
      {picked ? <p className="note">Selected {picked.sku}. Photos go to the listing folders only. The sheet is not edited.</p> : null}
      <div className="field">
        <label htmlFor="title">Title</label>
        <input id="title" value={title} onChange={(event) => setTitle(event.target.value)} />
      </div>
      <div className="field">
        <label htmlFor="vinted-price">Vinted price</label>
        <input id="vinted-price" inputMode="decimal" placeholder="50" value={price} onChange={(event) => setPrice(event.target.value)} />
      </div>
      <div className="depop-live">
        <span>Depop price · 10% under Vinted, nearest pound</span>
        <strong>{depop ? formatGbp(depop) : '—'}</strong>
        <span className="muted">The Depop folder uses this price. The Vinted folder uses {vinted ? formatGbp(vinted) : 'the Vinted price'}.</span>
      </div>
      <fieldset>
        <legend>Platforms</legend>
        <div className="platforms">
          {([
            ['vinted', 'Vinted'],
            ['depop', 'Depop'],
            ['ebay', 'eBay'],
          ] as Array<[PlatformKey, string]>).map(([key, label]) => (
            <label key={key} className={platforms[key] ? 'platform on' : 'platform'}>
              <input type="checkbox" checked={platforms[key]} onChange={(event) => setPlatforms((current) => ({ ...current, [key]: event.target.checked }))} />
              {label}
            </label>
          ))}
        </div>
        <p className="note">{platforms.ebay ? 'eBay is paused. Turning it on files photos in the shared eBay and Depop folder at the Depop price.' : 'eBay is paused, so it stays off. Vinted and Depop are the usual pair.'}</p>
      </fieldset>
      <div className="field">
        <label htmlFor="size">UK size</label>
        <select id="size" value={size} onChange={(event) => setSize(event.target.value)}>
          <option value="">Choose</option>
          {SIZES.map((item) => <option key={item}>{item}</option>)}
        </select>
      </div>
      <div className="field">
        <label htmlFor="gender">Gender</label>
        <select id="gender" value={gender} onChange={(event) => setGender(event.target.value)}>
          <option value="">Choose</option>
          {GENDERS.map((item) => <option key={item}>{item}</option>)}
        </select>
      </div>
      <div className="field">
        <label htmlFor="condition">Condition</label>
        <select id="condition" value={condition} onChange={(event) => setCondition(event.target.value)}>
          <option value="">Choose</option>
          {CONDITIONS.map((item) => <option key={item}>{item}</option>)}
        </select>
      </div>
      <div className="field">
        <label htmlFor="category">Category</label>
        <select id="category" value={category} onChange={(event) => setCategory(event.target.value)}>
          {CATEGORIES.map((item) => <option key={item}>{item}</option>)}
        </select>
      </div>
      <div className="field">
        <label htmlFor="flaws">Flaws and notes</label>
        <textarea id="flaws" value={flaws} onChange={(event) => setFlaws(event.target.value)} placeholder="Scuffs, yellowing, missing lace..." />
      </div>
      <div className="field">
        <label>Photos</label>
        <label className="add-photos">
          Add photos
          <input type="file" accept="image/*" multiple onChange={(event) => { void onFiles(event.target.files); event.target.value = ''; }} />
        </label>
        <p className="note">Photos are compressed on this device before they upload. Put the authenticity shots at the end, then use the arrows if they land in the wrong place.</p>
        {photos.map((photo, index) => (
          <div
            key={photo.id}
            className="photo"
            draggable
            onDragStart={() => setDrag(index)}
            onDragOver={(event) => event.preventDefault()}
            onDrop={() => { if (drag != null) move(drag, index); setDrag(null); }}
          >
            <img src={photo.preview} alt="" />
            <div className="photo-body">
              <strong>{String(index + 1).padStart(2, '0')}.jpg</strong>
              {index >= photos.length - 3 && photos.length >= 3 ? <span className="muted">End of the set</span> : <span className="muted">{Math.round(photo.blob.size / 1024)} KB</span>}
              <div className="photo-actions">
                <button className="icon-btn" type="button" onClick={() => move(index, index - 1)} disabled={index === 0}>Up</button>
                <button className="icon-btn" type="button" onClick={() => move(index, index + 1)} disabled={index === photos.length - 1}>Down</button>
                <button className="icon-btn" type="button" onClick={() => setPhotos((current) => current.filter((item) => item.id !== photo.id))}>Remove</button>
              </div>
            </div>
          </div>
        ))}
      </div>
      <div className="checklist">
        <strong>Authenticity photos, at the end of the set</strong>
        <p className="note">Shoot the outsole, the insole, and the size label last so the listing bot leaves them at the back.</p>
        {AUTHENTICITY.map((item) => (
          <label key={item.id}>
            <input type="checkbox" checked={Boolean(checks[item.id])} onChange={(event) => setChecks((current) => ({ ...current, [item.id]: event.target.checked }))} />
            {item.label} is in this set, near the end
          </label>
        ))}
      </div>
      {busy ? (
        <div className="panel">
          <div className="progress-track"><div className="progress-fill" style={{ width: `${progress.pct}%` }} /></div>
          <p>{progress.label}</p>
        </div>
      ) : null}
      <button className="btn-primary" type="submit" disabled={busy || !readyChecks} style={{ marginTop: 14 }}>
        {busy ? 'Sending' : 'Upload photos'}
      </button>
    </form>
  );
}

async function compressToJpeg(file: File): Promise<Blob> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error('Could not read a photo. Use a JPEG or PNG. If the phone saves HEIC, switch the camera to Most Compatible.');
  }
  const maxEdge = 2000;
  const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not prepare a photo.');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  let quality = 0.82;
  let blob = await canvasToBlob(canvas, quality);
  while (blob.size > 1_600_000 && quality > 0.5) {
    quality = Math.round((quality - 0.08) * 100) / 100;
    blob = await canvasToBlob(canvas, quality);
  }
  if (blob.size > 3_500_000) throw new Error('A photo is still too large after compressing.');
  return blob;
}

function canvasToBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('Could not compress a photo.')), 'image/jpeg', quality);
  });
}

async function postJson(url: string, body: unknown): Promise<Record<string, unknown>> {
  const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || payload.ok === false) throw new Error(payload.error || 'Upload failed.');
  return payload as Record<string, unknown>;
}

function postForm(url: string, form: FormData, onProgress: (ratio: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(event.loaded / event.total);
    };
    xhr.onload = () => {
      try {
        const payload = JSON.parse(xhr.responseText || '{}');
        if (xhr.status >= 200 && xhr.status < 300 && payload.ok !== false) resolve();
        else reject(new Error(payload.error || 'A photo did not upload.'));
      } catch {
        reject(new Error('A photo did not upload.'));
      }
    };
    xhr.onerror = () => reject(new Error('Network error during upload.'));
    xhr.send(form);
  });
}
