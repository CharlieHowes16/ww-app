import { Readable } from "stream";
import { google } from "googleapis";
import { buildPayload, type BooksPayload, type TabGrid, type Tabs } from "./books";
import { driveReady, googleReady, readConfig, type AppConfig } from "./config";
import { londonToday } from "./dates";
import { demoBooks } from "./demo";
import { friendlyGoogleError, type GoogleErrorContext } from "./errors";
import { drivePace, KeyLock, RequestGate, TtlCache, withGoogleRetry } from "./google-quota";
import { NOTE_HEADERS, noteToRow, parseNotes, type Note } from "./notes";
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
const PHOTO_MAX_BYTES = 2_500_000;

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
const freshFolders = new Map<string, number>();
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
    authState.ready = withGoogleRetry(() => auth.authorize().then(() => undefined)).catch((err: unknown) => {
      if (authState?.auth === auth) authState.ready = null;
      throw err;
    });
  }
  await authState.ready;
}

function sheetsApi(config: AppConfig): Sheets {
  const auth = authClient(config);
  if (sheetsClient) return sheetsClient;
  sheetsClient = google.sheets({ version: "v4", auth });
  return sheetsClient;
}

function driveApi(config: AppConfig): Drive {
  const auth = authClient(config);
  if (driveClient) return driveClient;
  driveClient = google.drive({ version: "v3", auth });
  return driveClient;
}

async function sheetsCall<T>(config: AppConfig, run: (sheets: Sheets) => Promise<T>): Promise<T> {
  await authorize(config);
  const sheets = sheetsApi(config);
  return withGoogleRetry(() => run(sheets));
}

async function driveCall<T>(config: AppConfig, run: (drive: Drive) => Promise<T>): Promise<T> {
  await authorize(config);
  const drive = driveApi(config);
  return withGoogleRetry(() => driveGate.run(() => run(drive)));
}

function quoteDrive(value: string): string {
  return `'${value.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'`;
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

function markFreshFolder(id: string) {
  freshFolders.set(id, Date.now());
}

function isFreshFolder(id: string): boolean {
  const at = freshFolders.get(id);
  if (!at) return false;
  if (Date.now() - at > FILE_ID_TTL_MS) {
    freshFolders.delete(id);
    return false;
  }
  return true;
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
  freshFolders.clear();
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

export type PendingUpload = {
  exp: number;
  photoCount: number;
  folders: { id: string; url: string; label: string; name: string; platforms: string[] }[];
  details: DetailsInput;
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
      freshFolders.delete(item.id);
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
) {
  const known = cachedFileId(folderId, name);
  if (known) {
    await driveCall(config, (drive) =>
      drive.files.update({
        fileId: known,
        supportsAllDrives: true,
        media: { mimeType: mime, body: Readable.from(bytes) },
      }),
    );
    return;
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
    return;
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
    return;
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
}

export async function startUpload(input: {
  sku: string;
  title: string;
  priceLabel: string;
  condition: string;
  platforms: string[];
  photoCount: number;
  details: DetailsInput;
}): Promise<{ token: string; folders: PendingUpload["folders"]; demo: boolean }> {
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
        const existing = await listNames(config, plan.folderId);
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
        markFreshFolder(id);
        await putFile(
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
        });
      });
    }
    const pending: PendingUpload = {
      exp: Date.now() + 30 * 60 * 1000,
      photoCount: input.photoCount,
      folders,
      details: input.details,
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

export async function addUploadPhoto(token: string, index: number, bytes: Uint8Array) {
  if (token === "demo") return { name: `${String(index).padStart(2, "0")}.jpg`, demo: true };
  const config = readConfig();
  const pending = await readPending(token);
  if (!Number.isInteger(index) || index < 1 || index > pending.photoCount) {
    throw new Error("Photo number is out of range.");
  }
  if (bytes.length < 100 || bytes.length > PHOTO_MAX_BYTES) {
    throw new Error("A photo is still too large after compressing. Remove it and try again.");
  }
  if (!isJpeg(bytes)) throw new Error("A photo was not a JPEG. Add it again.");
  const name = `${String(index).padStart(2, "0")}.jpg`;
  try {
    const body = Buffer.from(bytes);
    for (const folder of pending.folders) {
      const assumeNew = isFreshFolder(folder.id) && !cachedFileId(folder.id, name);
      await putFile(config, folder.id, name, "image/jpeg", body, assumeNew);
    }
    return { name, demo: false };
  } catch (err) {
    throw wrapGoogle(err, "upload");
  }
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
      const missingFromCache = expected.filter((name) => !cachedFileId(folder.id, name));
      if (!missingFromCache.length) continue;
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
      const jsonNew = isFreshFolder(folder.id) && !cachedFileId(folder.id, "details.json");
      const textNew = isFreshFolder(folder.id) && !cachedFileId(folder.id, "details.txt");
      await putFile(config, folder.id, "details.json", "application/json", Buffer.from(json), jsonNew);
      await putFile(config, folder.id, "details.txt", "text/plain", Buffer.from(text), textNew);
      await removeNamed(config, folder.id, "_uploading.txt");
    }
    return { demo: false, uploadedAt, folders: pending.folders };
  } catch (err) {
    if (err instanceof Error && /Photos did not all arrive/.test(err.message)) throw err;
    throw wrapGoogle(err, "upload");
  }
}

async function removeNamed(config: AppConfig, folderId: string, name: string) {
  const known = cachedFileId(folderId, name);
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
