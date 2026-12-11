import { fetchDeadline, NET } from "./fetch-deadline";
import { sendPreparedPhoto } from "./send-photo";

export type UploadPhoto = { id: string; blob: Blob; role: string };

/** Listing fields the start route already understands. Folder names and details.json are built on the server. */
export type UploadListing = {
  sku: string;
  title: string;
  price: string;
  size: string;
  gender: string;
  condition: string;
  conditionNote: string;
  category: string;
  platforms: string[];
  botNote: string;
  rowNumber: number | null;
  item: string;
};

export type DriveFolderLink = { label: string; name: string; url: string };

export type UploadPhase = "folders" | "photo" | "details" | "done";

export type UploadProgress = {
  phase: UploadPhase;
  /** Plain status, for example "3 of 6 uploaded". A ticking clock is added while a request is in flight. */
  message: string;
  uploaded: number;
  total: number;
  photoId?: string;
  photoState?: "uploading" | "done" | "error";
};

export type UploadResume = { token: string; nextIndex: number; clientId: string };

export type UploadResult = {
  demo: boolean;
  folders: DriveFolderLink[];
  uploaded: number;
  total: number;
};

export class UploadFailed extends Error {
  resume: UploadResume;
  photoId: string;

  constructor(message: string, resume: UploadResume, photoId = "") {
    super(message);
    this.name = "UploadFailed";
    this.resume = resume;
    this.photoId = photoId;
  }
}

type FetchImpl = typeof fetch;

export type UploadRunOptions = {
  listing: UploadListing;
  /** Sent in this order. 01.jpg is the first item. Nothing here reorders the set. */
  photos: UploadPhoto[];
  resume?: UploadResume | null;
  onProgress?: (progress: UploadProgress) => void;
  fetchImpl?: FetchImpl;
  /** Test hook. Production uses NET. */
  deadlines?: Partial<{ start: number; finish: number; session: number; put: number; commit: number; photo: number }>;
  retries?: number;
};

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

function foldersFrom(value: unknown): DriveFolderLink[] {
  if (!Array.isArray(value)) return [];
  return value.map((item) => {
    const record = asRecord(item);
    return {
      label: String(record.label || "Folder"),
      name: String(record.name || ""),
      url: String(record.url || ""),
    };
  });
}

async function readBody(res: Response): Promise<Record<string, unknown>> {
  const text = await res.text();
  try {
    return asRecord(JSON.parse(text));
  } catch {
    if (res.status === 413) return { error: "That photo is too large to send through the server (413). Your photos are still selected." };
    if (res.status === 504 || res.status === 408) return { error: "The upload timed out. Your photos are still selected. Send again to continue." };
    return { error: text.trim().slice(0, 180) || `The upload failed (${res.status}). Your photos are still selected.` };
  }
}

function keepSelected(message: string): string {
  return /still selected/i.test(message) ? message : `${message} Your photos are still selected.`;
}

function countLine(uploaded: number, total: number): string {
  return `${uploaded} of ${total} uploaded`;
}

/**
 * Open the Drive folders, send each photo on its own, then write details.json.
 * Progress is counted in photos, not in a made-up percentage.
 * A failed step throws UploadFailed with a resume point and a message safe to show.
 */
export async function runUpload(options: UploadRunOptions): Promise<UploadResult> {
  const photos = options.photos;
  const total = photos.length;
  const fetchImpl = options.fetchImpl ?? fetch;
  const onProgress = options.onProgress ?? (() => undefined);
  const retries = options.retries ?? 1;
  const deadlines = {
    start: options.deadlines?.start ?? NET.start,
    finish: options.deadlines?.finish ?? NET.finish,
    session: options.deadlines?.session ?? NET.session,
    put: options.deadlines?.put ?? NET.put,
    commit: options.deadlines?.commit ?? NET.commit,
    photo: options.deadlines?.photo ?? NET.photo,
  };
  let token = options.resume?.token || "";
  let nextIndex = token ? options.resume?.nextIndex || 0 : 0;
  const clientId = options.resume?.clientId || crypto.randomUUID();
  let folders: DriveFolderLink[] = [];
  let stop = () => {};
  const resume = (): UploadResume => ({ token, nextIndex, clientId });

  const report = (progress: Omit<UploadProgress, "message"> & { label: string }, ticking: boolean) => {
    stop();
    const { label, ...rest } = progress;
    const emit = (message: string) => onProgress({ ...rest, message });
    if (!ticking) {
      emit(label);
      return;
    }
    const started = Date.now();
    const tick = () => {
      const seconds = Math.round((Date.now() - started) / 1000);
      emit(seconds > 0 ? `${label} · ${seconds}s` : label);
    };
    tick();
    const id = setInterval(tick, 1000);
    stop = () => clearInterval(id);
  };

  try {
    if (!token) {
      report({ phase: "folders", label: "Opening the Drive folders", uploaded: 0, total }, true);
      let started: Record<string, unknown>;
      try {
        const res = await fetchDeadline(
          "/api/upload/start",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              sku: options.listing.sku,
              title: options.listing.title,
              price: options.listing.price,
              size: options.listing.size,
              gender: options.listing.gender,
              condition: options.listing.condition,
              conditionNote: options.listing.conditionNote,
              category: options.listing.category,
              platforms: options.listing.platforms,
              botNote: options.listing.botNote,
              photoCount: total,
              photoRoles: photos.map((photo) => photo.role),
              rowNumber: options.listing.rowNumber,
              item: options.listing.item,
              clientId,
            }),
          },
          {
            timeoutMs: deadlines.start,
            retries,
            label: "Opening the Drive folders",
            fetchImpl,
            onAttempt: (attempt) => {
              if (attempt > 0) report({ phase: "folders", label: "Opening the Drive folders again", uploaded: 0, total }, true);
            },
          },
        );
        started = await readBody(res);
        if (!res.ok) throw new Error(String(started.error || "Could not start the upload."));
      } catch (err) {
        const message = err instanceof Error ? err.message : "Could not start the upload.";
        throw new UploadFailed(keepSelected(message), resume());
      }
      token = String(started.token || "");
      if (!token) throw new UploadFailed(keepSelected("Could not start the upload."), resume());
      folders = foldersFrom(started.folders);
      nextIndex = 0;
    } else if (nextIndex > 0) {
      for (let index = 0; index < nextIndex && index < total; index += 1) {
        onProgress({
          phase: "photo",
          message: countLine(index + 1, total),
          uploaded: index + 1,
          total,
          photoId: photos[index]?.id,
          photoState: "done",
        });
      }
    }

    for (let index = nextIndex; index < total; index += 1) {
      const photo = photos[index];
      if (!photo) break;
      const place = index + 1;
      report(
        {
          phase: "photo",
          label: `Uploading ${place} of ${total}`,
          uploaded: index,
          total,
          photoId: photo.id,
          photoState: "uploading",
        },
        true,
      );
      try {
        const sent = await sendPreparedPhoto({
          token,
          index: place,
          blob: photo.blob,
          fetchImpl,
          deadlines,
          onPhase: (phase) => {
            const label = phase === "server" ? `Sending ${place} of ${total} through Wearwhile` : `Uploading ${place} of ${total}`;
            report(
              { phase: "photo", label, uploaded: index, total, photoId: photo.id, photoState: "uploading" },
              true,
            );
          },
        });
        token = sent.token;
        nextIndex = place;
        report(
          {
            phase: "photo",
            label: countLine(place, total),
            uploaded: place,
            total,
            photoId: photo.id,
            photoState: "done",
          },
          false,
        );
      } catch (err) {
        const message = err instanceof Error ? err.message : "A photo failed.";
        onProgress({
          phase: "photo",
          message: keepSelected(message),
          uploaded: index,
          total,
          photoId: photo.id,
          photoState: "error",
        });
        throw new UploadFailed(keepSelected(message), resume(), photo.id);
      }
    }

    report({ phase: "details", label: "Writing the details", uploaded: total, total }, true);
    let finished: Record<string, unknown>;
    try {
      const res = await fetchDeadline(
        "/api/upload/finish",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token }),
        },
        {
          timeoutMs: deadlines.finish,
          retries,
          label: "Writing the details",
          fetchImpl,
          onAttempt: (attempt) => {
            if (attempt > 0) report({ phase: "details", label: "Writing the details again", uploaded: total, total }, true);
          },
        },
      );
      finished = await readBody(res);
      if (!res.ok) throw new Error(String(finished.error || "Could not finish the upload."));
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not finish the upload.";
      throw new UploadFailed(keepSelected(message), resume());
    }
    const finishedFolders = foldersFrom(finished.folders);
    if (finishedFolders.length) folders = finishedFolders;
    onProgress({ phase: "done", message: countLine(total, total), uploaded: total, total });
    return { demo: Boolean(finished.demo), folders, uploaded: total, total };
  } finally {
    stop();
  }
}
