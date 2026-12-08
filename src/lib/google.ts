import { Readable } from "stream";
import { google } from "googleapis";
import { buildPayload, type BooksPayload, type TabGrid, type Tabs } from "./books";
import { driveReady, googleReady, readConfig, type AppConfig } from "./config";
import { londonToday } from "./dates";
import { withDeadline } from "./deadline";
import { demoBooks } from "./demo";
import { friendlyGoogleError, type GoogleErrorContext } from "./errors";
import { fetchDeadline } from "./fetch-deadline";
import { drivePace, KeyLock, RequestGate, TtlCache, withGoogleRetry } from "./google-quota";
import { NOTE_HEADERS, noteToRow, parseNotes, type Note } from "./notes";
import { PHOTO_MAX_UPLOAD_BYTES, photoTooBigMessage } from "./photo-prep";
import { openJson, sealJson } from "./session";
import {
  assertSafeDestination,
  buildDetails,
  buildFolderName,
  expectedPhotoNames,
  formatDetailsText,
  isJpeg,
  isPostedName,
  missingPhotoNames,
  photoFileName,
  planDestinations,
  POSTED_FOLDER_NAME,
  uniqueName,
  type DetailsInput,
} from "./upload";

const BOOKS_TTL_MS = 60_000;
const NOTES_TTL_MS = 30_000;
const SHEET_META_TTL_MS = 10 * 60_000;
const PARENT_NAME_TTL_MS = 5 * 60_000;
const FOLDER_INDEX_TTL_MS = 45_000;
const FILE_ID_TTL_MS = 30 * 60_000;
const PHOTO_MAX_BYTES = PHOTO_MAX_UPLOAD_BYTES;
/** One Drive or Sheets call. Longer than a slow reply, shorter than a hung socket. */
const GOOGLE_CALL_TIMEOUT_MS = 25_000;
const GOOGLE_DEADLINE_MS = GOOGLE_CALL_TIMEOUT_MS + 2_000;

const RANGES: Record<string, string> = {
  "Inventory Tracker": "'Inventory Tracker'!A1:J",
  "Item Profits": "'Item Profits'!A1:H",
  Purchases: "Purchases!A1:N",
  Expenses: "Expenses!A1:F",
  Spending: "Spending!A1:H",
  Cashflow: "Cashflow!A1:U",
  "KPI Dash": "'KPI Dash'!A1:N",
  "Product Performance": "'Product Performance'!A1:J",
};

type Sheets = ReturnType<typeof google.sheets>;
type Drive = ReturnType<typeof google.drive>;
type Auth = InstanceType<typeof google.auth.JWT>;
type DriveFile = { id: string; name: string };
type CreatedFolder = { id: string; parentId: string; name: string };

const booksCache = new TtlCache<BooksResult>(BOOKS_TTL_MS);
const notesCache = new TtlCache<{ notes: Note[]; source: "live" }>(NOTES_TTL_MS);
const sheetTitlesCache = new TtlCache<string[]>(SHEET_META_TTL_MS);
const parentNames = new TtlCache<string>(PARENT_NAME_TTL_MS);
const folderIndex = new TtlCache<DriveFile[]>(FOLDER_INDEX_TTL_MS);
const fileIds = new Map<string, { id: string; at: number }>();
const parentLocks = new KeyLock();
const driveGate = new RequestGate(drivePace);

let authState: { fingerprint: string; auth: Auth; ready: Promise<void> | null } | null = null;
let sheetsClient: Sheets | null = null;
let driveClient: Drive | null = null;
let notesReadyFor: { id: string; ready: Promise<void> } | null = null;

function authFingerprint(config: AppConfig): string {
  return `${config.clientEmail}\n${config.privateKey}`;
}

function authClient(config: AppConfig): Auth {
  const fingerprint = authFingerprint(config);
  if (authState?.fingerprint === fingerprint) return authState.auth;
  const auth = new google.auth.JWT({
    email: config.clientEmail,
    key: config.privateKey,
    scopes: ["https://www.googleapis.com/auth/spreadsheets", "https://www.googleapis.com/auth/drive"],
  });
  authState = { fingerprint, auth, ready: null };
  sheetsClient = null;
  driveClient = null;
  notesReadyFor = null;
  return auth;
}

/** One token fetch shared by every Sheets and Drive call in this process. */
async function authorize(config: AppConfig): Promise<void> {
  const auth = authClient(config);
  if (!authState || authState.auth !== auth) return;
  if (!authState.ready) {
    authState.ready = withGoogleRetry(() =>
      withDeadline(auth.authorize().then(() => undefined), GOOGLE_DEADLINE_MS, "Google sign-in"),
    ).catch((err: unknown) => {
      if (authState?.auth === auth) authState.ready = null;
      throw err;
    });
  }
  await authState.ready;
}

function sheetsApi(config: AppConfig): Sheets {
  const auth = authClient(config);
  if (sheetsClient) return sheetsClient;
  sheetsClient = google.sheets({ version: "v4", auth, timeout: GOOGLE_CALL_TIMEOUT_MS });
  return sheetsClient;
}

function driveApi(config: AppConfig): Drive {
  const auth = authClient(config);
  if (driveClient) return driveClient;
  driveClient = google.drive({ version: "v3", auth, timeout: GOOGLE_CALL_TIMEOUT_MS });
  return driveClient;
}

async function sheetsCall<T>(config: AppConfig, run: (sheets: Sheets) => Promise<T>): Promise<T> {
  await authorize(config);
  const sheets = sheetsApi(config);
  return withGoogleRetry(() => withDeadline(run(sheets), GOOGLE_DEADLINE_MS, "Google Sheets"));
}

async function driveCall<T>(config: AppConfig, run: (drive: Drive) => Promise<T>): Promise<T> {
  await authorize(config);
  const drive = driveApi(config);
  // The deadline sits inside the gate so a stuck call releases the slot instead of wedging this process.
  return withGoogleRetry(() => driveGate.run(() => withDeadline(run(drive), GOOGLE_DEADLINE_MS, "Google Drive")));
}

function quoteDrive(value: string): string {
  return `'${value.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'`;
}

/** Names that could collide with a new pair folder, without listing the whole to-post directory. */
export function folderCollisionQuery(parentId: string, baseName: string): string {
  return `${quoteDrive(parentId)} in parents and trashed = false and name contains ${quoteDrive(baseName)}`;
}

function fileKey(folderId: string, name: string): string {
  return `${folderId}\n${name}`;
}

function cachedFileId(folderId: string, name: string): string | undefined {
  const hit = fileIds.get(fileKey(folderId, name));
  if (!hit) return undefined;
  if (Date.now() - hit.at > FILE_ID_TTL_MS) {
    fileIds.delete(fileKey(folderId, name));
    return undefined;
  }
  return hit.id;
}

function rememberFileId(folderId: string, name: string, id: string) {
  fileIds.set(fileKey(folderId, name), { id, at: Date.now() });
}

function rememberFile(folderId: string, name: string, id: string) {
  rememberFileId(folderId, name, id);
  const listed = folderIndex.peek(folderId);
  if (listed && !listed.some((file) => file.id === id || file.name === name)) {
    folderIndex.set(folderId, [...listed, { id, name }]);
  }
}

function forgetFile(folderId: string, name: string) {
  fileIds.delete(fileKey(folderId, name));
  const listed = folderIndex.peek(folderId);
  if (listed) folderIndex.set(folderId, listed.filter((file) => file.name !== name));
}

function wrapGoogle(err: unknown, context: GoogleErrorContext): Error {
  return new Error(friendlyGoogleError(err, context));
}

async function readTabs(config: AppConfig): Promise<Tabs> {
  const ranges = Object.values(RANGES);
  const [raw, formatted] = await Promise.all([
    sheetsCall(config, (sheets) =>
      sheets.spreadsheets.values.batchGet({
        spreadsheetId: config.spreadsheetId,
        ranges,
        valueRenderOption: "UNFORMATTED_VALUE",
        dateTimeRenderOption: "SERIAL_NUMBER",
      }),
    ),
    sheetsCall(config, (sheets) =>
      sheets.spreadsheets.values.batchGet({
        spreadsheetId: config.spreadsheetId,
        ranges,
        valueRenderOption: "FORMATTED_VALUE",
      }),
    ),
  ]);
  const names = Object.keys(RANGES);
  const tabs: Tabs = {};
  names.forEach((name, index) => {
    const values = (raw.data.valueRanges?.[index]?.values || []) as unknown[][];
    const display = ((formatted.data.valueRanges?.[index]?.values || []) as unknown[][]).map((row) =>
      row.map((cell) => String(cell ?? "").trim()),
    );
    const grid: TabGrid = { values, display };
    (tabs as Record<string, TabGrid>)[name] = grid;
  });
  return tabs;
}

export type BooksResult = {
  payload: BooksPayload;
  source: "live" | "demo";
  syncedAt: string;
  warning?: string;
};

async function readLiveBooks(config: AppConfig): Promise<BooksResult> {
  const tabs = await readTabs(config);
  const payload = buildPayload(tabs, {
    today: londonToday(),
    budgetBase: config.budgetBase,
    budgetBonus: config.budgetBonus,
    budgetEvery: config.budgetEvery,
  });
  const syncedAt = new Date().toISOString();
  const warning = payload.warnings.length ? payload.warnings.join(" ") : undefined;
  return { payload, source: "live", syncedAt, warning };
}

export async function loadBooks(fresh = false): Promise<BooksResult> {
  const config = readConfig();
  if (!googleReady(config)) {
    const today = londonToday();
    return { payload: demoBooks(today), source: "demo", syncedAt: new Date().toISOString() };
  }
  try {
    return await booksCache.resolve(config.spreadsheetId, () => readLiveBooks(config), fresh);
  } catch (err) {
    throw wrapGoogle(err, "books");
  }
}

export function clearBooksCache() {
  booksCache.invalidate();
}

export function resetGoogleCaches() {
  booksCache.invalidate();
  notesCache.invalidate();
  sheetTitlesCache.invalidate();
  parentNames.invalidate();
  folderIndex.invalidate();
  fileIds.clear();
  clearStartedUploads();
  authState = null;
  sheetsClient = null;
  driveClient = null;
  notesReadyFor = null;
}

async function sheetTitles(config: AppConfig): Promise<string[]> {
  return sheetTitlesCache.resolve(config.spreadsheetId, async () => {
    const meta = await sheetsCall(config, (sheets) =>
      sheets.spreadsheets.get({
        spreadsheetId: config.spreadsheetId,
        fields: "sheets.properties.title",
      }),
    );
    return (meta.data.sheets || []).map((sheet) => sheet.properties?.title || "").filter(Boolean);
  });
}

async function ensureNotesSheet(config: AppConfig) {
  if (notesReadyFor?.id === config.spreadsheetId) return notesReadyFor.ready;
  const ready = ensureNotesSheetOnce(config).catch((err: unknown) => {
    if (notesReadyFor?.ready === ready) notesReadyFor = null;
    throw err;
  });
  notesReadyFor = { id: config.spreadsheetId, ready };
  return ready;
}

async function ensureNotesSheetOnce(config: AppConfig) {
  const titles = await sheetTitles(config);
  if (titles.includes("Notes")) return;
  await sheetsCall(config, (sheets) =>
    sheets.spreadsheets.batchUpdate({
      spreadsheetId: config.spreadsheetId,
      requestBody: {
        requests: [
          {
            addSheet: {
              properties: { title: "Notes", gridProperties: { frozenRowCount: 1 } },
            },
          },
        ],
      },
    }),
  );
  sheetTitlesCache.set(config.spreadsheetId, [...titles, "Notes"]);
}

async function writeNotes(config: AppConfig, notes: Note[]) {
  await sheetsCall(config, (sheets) =>
    sheets.spreadsheets.values.clear({
      spreadsheetId: config.spreadsheetId,
      range: "Notes!A:G",
    }),
  );
  await sheetsCall(config, (sheets) =>
    sheets.spreadsheets.values.update({
      spreadsheetId: config.spreadsheetId,
      range: "Notes!A1",
      valueInputOption: "RAW",
      requestBody: {
        values: [[...NOTE_HEADERS], ...notes.map(noteToRow)],
      },
    }),
  );
}

async function readNotesFromSheet(config: AppConfig): Promise<Note[]> {
  await ensureNotesSheet(config);
  const res = await sheetsCall(config, (sheets) =>
    sheets.spreadsheets.values.get({
      spreadsheetId: config.spreadsheetId,
      range: "Notes!A1:G",
      valueRenderOption: "FORMATTED_VALUE",
    }),
  );
  const display = ((res.data.values || []) as unknown[][]).map((row) => row.map((cell) => String(cell ?? "")));
  if (!display.length) {
    await writeNotes(config, []);
    return [];
  }
  return parseNotes(display);
}

export async function loadNotes(): Promise<{ notes: Note[]; source: "live" | "demo" }> {
  const config = readConfig();
  if (!googleReady(config)) return { notes: [], source: "demo" };
  try {
    return await notesCache.resolve(config.spreadsheetId, async () => ({
      notes: await readNotesFromSheet(config),
      source: "live" as const,
    }));
  } catch (err) {
    throw wrapGoogle(err, "notes");
  }
}

export async function saveNotes(notes: Note[]): Promise<Note[]> {
  const config = readConfig();
  if (!googleReady(config)) return notes;
  try {
    await ensureNotesSheet(config);
    await writeNotes(config, notes);
    notesCache.set(config.spreadsheetId, { notes, source: "live" });
    return notes;
  } catch (err) {
    notesCache.invalidate(config.spreadsheetId);
    throw wrapGoogle(err, "notes");
  }
}

export type UploadedFile = { folderId: string; name: string; fileId: string };

export type PendingFolder = {
  id: string;
  url: string;
  label: string;
  name: string;
  platforms: string[];
  uploadingId?: string;
};

export type PendingUpload = {
  exp: number;
  photoCount: number;
  folders: PendingFolder[];
  details: DetailsInput;
  /** File ids recorded in the token so the next serverless instance does not list the folder. */
  uploaded?: UploadedFile[];
};

function londonStamp(now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const get = (type: string) => parts.find((part) => part.type === type)?.value || "";
  return `${get("year")}-${get("month")}-${get("day")} ${get("hour")}:${get("minute")}:${get("second")}`;
}

async function fetchFolder(config: AppConfig, parentId: string): Promise<DriveFile[]> {
  const files: DriveFile[] = [];
  let pageToken: string | undefined;
  do {
    const res = await driveCall(config, (drive) =>
      drive.files.list({
        q: `${quoteDrive(parentId)} in parents and trashed = false`,
        fields: "nextPageToken, files(id, name)",
        pageSize: 200,
        pageToken,
        supportsAllDrives: true,
        includeItemsFromAllDrives: true,
      }),
    );
    for (const file of res.data.files || []) {
      if (file.id && file.name) files.push({ id: file.id, name: file.name });
    }
    pageToken = res.data.nextPageToken || undefined;
  } while (pageToken);
  return files;
}

async function listFolder(config: AppConfig, parentId: string): Promise<DriveFile[]> {
  const files = await folderIndex.resolve(parentId, () => fetchFolder(config, parentId));
  for (const file of files) {
    if (!cachedFileId(parentId, file.name)) rememberFileId(parentId, file.name, file.id);
  }
  return files;
}

async function listNames(config: AppConfig, parentId: string): Promise<string[]> {
  const files = await listFolder(config, parentId);
  return files.map((file) => file.name);
}

async function listMatchingNames(config: AppConfig, parentId: string, baseName: string): Promise<string[]> {
  const names: string[] = [];
  let pageToken: string | undefined;
  let pages = 0;
  do {
    const res = await driveCall(config, (drive) =>
      drive.files.list({
        q: folderCollisionQuery(parentId, baseName),
        fields: "nextPageToken, files(id, name)",
        pageSize: 100,
        pageToken,
        supportsAllDrives: true,
        includeItemsFromAllDrives: true,
      }),
    );
    for (const file of res.data.files || []) {
      if (file.name) names.push(file.name);
    }
    pageToken = res.data.nextPageToken || undefined;
    pages += 1;
  } while (pageToken && pages < 5);
  return names;
}

async function parentName(config: AppConfig, parentId: string): Promise<string> {
  return parentNames.resolve(parentId, async () => {
    const meta = await driveCall(config, (drive) =>
      drive.files.get({
        fileId: parentId,
        fields: "id, name",
        supportsAllDrives: true,
      }),
    );
    return meta.data.name || "";
  });
}

async function trashQuietly(config: AppConfig, created: CreatedFolder[]) {
  for (const item of created) {
    try {
      await driveCall(config, (drive) =>
        drive.files.update({
          fileId: item.id,
          supportsAllDrives: true,
          requestBody: { trashed: true },
        }),
      );
      forgetFile(item.parentId, item.name);
    } catch {
      /* best effort */
    }
  }
}

async function putFile(
  config: AppConfig,
  folderId: string,
  name: string,
  mime: string,
  bytes: Buffer,
  assumeNew: boolean,
  knownId?: string,
): Promise<string> {
  const known = knownId || cachedFileId(folderId, name);
  if (known) {
    await driveCall(config, (drive) =>
      drive.files.update({
        fileId: known,
        supportsAllDrives: true,
        media: { mimeType: mime, body: Readable.from(bytes) },
      }),
    );
    rememberFile(folderId, name, known);
    return known;
  }
  if (assumeNew) {
    const created = await driveCall(config, (drive) =>
      drive.files.create({
        supportsAllDrives: true,
        requestBody: { name, parents: [folderId] },
        media: { mimeType: mime, body: Readable.from(bytes) },
        fields: "id",
      }),
    );
    const id = created.data.id;
    if (!id) throw new Error("Drive did not return the new file.");
    rememberFile(folderId, name, id);
    return id;
  }
  const listed = await listFolder(config, folderId);
  const found = listed.find((file) => file.name === name)?.id;
  if (found) {
    rememberFileId(folderId, name, found);
    await driveCall(config, (drive) =>
      drive.files.update({
        fileId: found,
        supportsAllDrives: true,
        media: { mimeType: mime, body: Readable.from(bytes) },
      }),
    );
    return found;
  }
  const created = await driveCall(config, (drive) =>
    drive.files.create({
      supportsAllDrives: true,
      requestBody: { name, parents: [folderId] },
      media: { mimeType: mime, body: Readable.from(bytes) },
      fields: "id",
    }),
  );
  const id = created.data.id;
  if (!id) throw new Error("Drive did not return the new file.");
  rememberFile(folderId, name, id);
  return id;
}

type StartedUpload = { token: string; folders: PendingUpload["folders"]; demo: boolean };

const startedUploads = new TtlCache<StartedUpload>(10 * 60_000);
const startingUploads = new Map<string, Promise<StartedUpload>>();

function validClientId(value: string | undefined): string {
  const id = (value || "").trim();
  return /^[A-Za-z0-9-]{8,80}$/.test(id) ? id : "";
}

function clearStartedUploads() {
  startedUploads.invalidate();
  startingUploads.clear();
}

export async function startUpload(input: {
  sku: string;
  title: string;
  priceLabel: string;
  condition: string;
  platforms: string[];
  photoCount: number;
  details: DetailsInput;
  /** Same id on a retry returns the folders already opened, instead of creating another pair. */
  clientId?: string;
}): Promise<StartedUpload> {
  const clientId = validClientId(input.clientId);
  if (clientId) {
    const cached = startedUploads.peek(clientId);
    if (cached) return cached;
    const existing = startingUploads.get(clientId);
    if (existing) return existing;
  }
  const run = startUploadWork(input)
    .then((result) => {
      if (clientId) startedUploads.set(clientId, result);
      return result;
    })
    .finally(() => {
      if (clientId) startingUploads.delete(clientId);
    });
  if (clientId) startingUploads.set(clientId, run);
  return run;
}

async function startUploadWork(input: {
  sku: string;
  title: string;
  priceLabel: string;
  condition: string;
  platforms: string[];
  photoCount: number;
  details: DetailsInput;
}): Promise<StartedUpload> {
  const config = readConfig();
  if (!driveReady(config)) {
    return {
      token: "demo",
      demo: true,
      folders: planDestinations(input.platforms, {}).map((plan) => ({
        id: "",
        url: "",
        label: plan.label,
        name: buildFolderName({
          sku: input.sku,
          title: input.title,
          price: input.priceLabel,
          condition: input.condition,
        }),
        platforms: plan.platforms,
      })),
    };
  }
  if (!config.sessionSecret) throw new Error("Set WW_SESSION_SECRET before uploading photos.");

  const plans = planDestinations(input.platforms, {
    ebayDepop: config.ebayDepopFolderId,
    vinted: config.vintedFolderId,
  });
  if (!plans.length) throw new Error("Turn on at least one platform.");
  const allowed = [config.vintedFolderId, config.ebayDepopFolderId];
  const folderName = buildFolderName({
    sku: input.sku,
    title: input.title,
    price: input.priceLabel,
    condition: input.condition,
  });
  if (isPostedName(folderName)) throw new Error("Refusing to create a folder named Posted.");

  const created: CreatedFolder[] = [];
  try {
    const folders: PendingUpload["folders"] = [];
    for (const plan of plans) {
      await parentLocks.run(plan.folderId, async () => {
        if (!plan.folderId) throw new Error("A destination folder is not configured.");
        const name = await parentName(config, plan.folderId);
        const problem = assertSafeDestination(plan.folderId, name, allowed);
        if (problem) throw new Error(problem);
        if (name === POSTED_FOLDER_NAME) throw new Error("Refusing to put anything in the Posted folder.");
        const existing = await listMatchingNames(config, plan.folderId, folderName);
        const childName = uniqueName(existing, folderName);
        if (isPostedName(childName)) throw new Error("Refusing to create a folder named Posted.");
        const child = await driveCall(config, (drive) =>
          drive.files.create({
            supportsAllDrives: true,
            fields: "id, webViewLink",
            requestBody: {
              name: childName,
              mimeType: "application/vnd.google-apps.folder",
              parents: [plan.folderId],
            },
          }),
        );
        const id = child.data.id;
        if (!id) throw new Error("Drive did not return the new folder.");
        created.push({ id, parentId: plan.folderId, name: childName });
        rememberFile(plan.folderId, childName, id);
        const uploadingId = await putFile(
          config,
          id,
          "_uploading.txt",
          "text/plain",
          Buffer.from(
            "Upload in progress. If details.json is missing, this send did not finish. You can delete this folder.",
          ),
          true,
        );
        folders.push({
          id,
          url: child.data.webViewLink || "",
          label: plan.label,
          name: childName,
          platforms: plan.platforms,
          uploadingId,
        });
      });
    }
    const pending: PendingUpload = {
      exp: Date.now() + 30 * 60 * 1000,
      photoCount: input.photoCount,
      folders,
      details: input.details,
      uploaded: [],
    };
    const token = await sealJson(pending, config.sessionSecret);
    return { token, folders, demo: false };
  } catch (err) {
    await trashQuietly(config, created);
    if (err instanceof Error && /Refusing|not an upload|not configured|Posted/.test(err.message)) throw err;
    throw wrapGoogle(err, "upload");
  }
}

async function readPending(token: string): Promise<PendingUpload> {
  const config = readConfig();
  if (token === "demo") {
    return { exp: Date.now() + 1000, photoCount: MAX_SAFE, folders: [], details: {} };
  }
  if (!config.sessionSecret) throw new Error("Set WW_SESSION_SECRET before uploading photos.");
  const pending = await openJson<PendingUpload>(token, config.sessionSecret);
  if (!pending || pending.exp < Date.now() || !pending.folders?.length) {
    throw new Error("This upload expired. Start it again.");
  }
  return pending;
}

const MAX_SAFE = 20;

export function assertUploadPhoto(index: number, bytes: Uint8Array, photoCount: number): string {
  if (!Number.isInteger(index) || index < 1 || index > photoCount) {
    throw new Error("Photo number is out of range.");
  }
  if (bytes.length < 100 || bytes.length > PHOTO_MAX_BYTES) throw new Error(photoTooBigMessage());
  if (!isJpeg(bytes)) throw new Error("That photo was not a JPEG. Add it again.");
  return photoFileName(index);
}

async function sealPending(pending: PendingUpload): Promise<string> {
  const config = readConfig();
  if (!config.sessionSecret) throw new Error("Set WW_SESSION_SECRET before uploading photos.");
  return sealJson(pending, config.sessionSecret);
}

function rememberUploaded(pending: PendingUpload, file: UploadedFile): PendingUpload {
  const uploaded = (pending.uploaded || []).filter((item) => !(item.folderId === file.folderId && item.name === file.name));
  uploaded.push(file);
  return { ...pending, uploaded };
}

export async function addUploadPhoto(token: string, index: number, bytes: Uint8Array, checkExisting = false) {
  if (token === "demo") {
    const name = assertUploadPhoto(index, bytes, MAX_SAFE);
    return { name, demo: true, token };
  }
  const config = readConfig();
  const pending = await readPending(token);
  const name = assertUploadPhoto(index, bytes, pending.photoCount);
  try {
    const body = Buffer.from(bytes);
    let next = pending;
    for (const folder of pending.folders) {
      const known = (next.uploaded || []).find((item) => item.folderId === folder.id && item.name === name)?.fileId;
      const fileId = await putFile(config, folder.id, name, "image/jpeg", body, checkExisting ? false : !known, known);
      next = rememberUploaded(next, { folderId: folder.id, name, fileId });
    }
    return { name, demo: false, token: await sealPending(next) };
  } catch (err) {
    throw wrapGoogle(err, "upload");
  }
}

export type UploadSession = {
  folderId: string;
  label: string;
  name: string;
  url: string;
  fileId: string;
  done: boolean;
};

async function driveAccessToken(config: AppConfig): Promise<string> {
  await authorize(config);
  const access = await authClient(config).getAccessToken();
  if (!access.token) throw new Error("Could not sign in to Google Drive.");
  return access.token;
}

/** Start a Drive resumable session. The browser then PUTs the JPEG straight to this URL. */
export async function openResumableSession(input: {
  accessToken: string;
  folderId: string;
  name: string;
  byteLength: number;
  origin?: string;
  fetchImpl?: typeof fetch;
}): Promise<string> {
  const fetchImpl = input.fetchImpl ?? fetch;
  const res = await withGoogleRetry(async () => {
    const response = await fetchDeadline(
      "https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&supportsAllDrives=true",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${input.accessToken}`,
          "Content-Type": "application/json; charset=UTF-8",
          "X-Upload-Content-Type": "image/jpeg",
          "X-Upload-Content-Length": String(input.byteLength),
          ...(input.origin ? { Origin: input.origin } : {}),
        },
        body: JSON.stringify({
          name: input.name,
          mimeType: "image/jpeg",
          parents: [input.folderId],
        }),
      },
      { timeoutMs: GOOGLE_CALL_TIMEOUT_MS, retries: 0, label: "Drive upload session", fetchImpl },
    );
    if (response.ok) return response;
    const text = await response.text();
    const error = new Error(text || `Drive responded ${response.status}`) as Error & { status?: number };
    error.status = response.status;
    throw error;
  });
  const location = res.headers.get("location");
  if (!location) throw new Error("Drive did not start an upload session.");
  return location;
}

export async function createUploadSessions(token: string, index: number, byteLength: number, origin = "") {
  if (!Number.isFinite(byteLength) || byteLength < 100 || byteLength > PHOTO_MAX_BYTES) {
    throw new Error(photoTooBigMessage());
  }
  if (token === "demo") {
    return { demo: true as const, token, sessions: [] as UploadSession[] };
  }
  const config = readConfig();
  const pending = await readPending(token);
  if (!Number.isInteger(index) || index < 1 || index > pending.photoCount) {
    throw new Error("Photo number is out of range.");
  }
  const name = photoFileName(index);
  try {
    const accessToken = await driveAccessToken(config);
    const sessions: UploadSession[] = [];
    for (const folder of pending.folders) {
      const existing = (pending.uploaded || []).find((item) => item.folderId === folder.id && item.name === name);
      if (existing) {
        sessions.push({ folderId: folder.id, label: folder.label, name, url: "", fileId: existing.fileId, done: true });
        continue;
      }
      const url = await openResumableSession({ accessToken, folderId: folder.id, name, byteLength, origin });
      sessions.push({ folderId: folder.id, label: folder.label, name, url, fileId: "", done: false });
    }
    return { demo: false as const, token, sessions };
  } catch (err) {
    if (err instanceof Error && /Photo number|still over 1 MB/.test(err.message)) throw err;
    throw wrapGoogle(err, "upload");
  }
}

export async function recordUploadedFile(token: string, index: number, folderId: string, fileId: string) {
  if (token === "demo") return { demo: true as const, token, name: photoFileName(index) };
  const pending = await readPending(token);
  if (!Number.isInteger(index) || index < 1 || index > pending.photoCount) {
    throw new Error("Photo number is out of range.");
  }
  const folder = pending.folders.find((item) => item.id === folderId);
  if (!folder) throw new Error("That folder is not part of this upload.");
  const id = String(fileId || "").trim();
  if (!id || id.length > 200) throw new Error("Drive did not return the new file.");
  const name = photoFileName(index);
  const next = rememberUploaded(pending, { folderId, name, fileId: id });
  return { demo: false as const, token: await sealPending(next), name };
}

export async function finishUpload(token: string) {
  if (token === "demo") {
    return { demo: true, uploadedAt: londonStamp(), folders: [] as PendingUpload["folders"] };
  }
  const config = readConfig();
  const pending = await readPending(token);
  try {
    const expected = expectedPhotoNames(pending.photoCount);
    for (const folder of pending.folders) {
      const have = new Set((pending.uploaded || []).filter((item) => item.folderId === folder.id).map((item) => item.name));
      for (const name of expected) {
        if (cachedFileId(folder.id, name)) have.add(name);
      }
      const missingFromKnown = missingPhotoNames([...have], expected);
      if (!missingFromKnown.length) continue;
      const names = await listNames(config, folder.id);
      const missing = missingPhotoNames(names, expected);
      if (missing.length) {
        throw new Error(`Photos did not all arrive (${missing.join(", ")}). Nothing was marked ready.`);
      }
    }
    const uploadedAt = londonStamp();
    const details = buildDetails({
      ...pending.details,
      uploadedAtLondon: uploadedAt,
      photoFiles: expected,
      destinations: pending.folders.map((folder) => ({
        label: folder.label,
        platforms: folder.platforms,
        folderId: folder.id,
        folderUrl: folder.url,
        folderName: folder.name,
      })),
    });
    const json = JSON.stringify(details, null, 2);
    const text = formatDetailsText(details);
    for (const folder of pending.folders) {
      await putFile(config, folder.id, "details.json", "application/json", Buffer.from(json), true);
      await putFile(config, folder.id, "details.txt", "text/plain", Buffer.from(text), true);
      await removeNamed(config, folder.id, "_uploading.txt", folder.uploadingId);
    }
    return { demo: false, uploadedAt, folders: pending.folders };
  } catch (err) {
    if (err instanceof Error && /Photos did not all arrive/.test(err.message)) throw err;
    throw wrapGoogle(err, "upload");
  }
}

async function removeNamed(config: AppConfig, folderId: string, name: string, knownId?: string) {
  const known = knownId || cachedFileId(folderId, name);
  const ids = known ? [known] : (await listFolder(config, folderId)).filter((file) => file.name === name).map((file) => file.id);
  for (const id of ids) {
    await driveCall(config, (drive) =>
      drive.files.update({
        fileId: id,
        supportsAllDrives: true,
        requestBody: { trashed: true },
      }),
    );
  }
  forgetFile(folderId, name);
}
