import { Readable } from "stream";
import { google } from "googleapis";
import { buildPayload, type BooksPayload, type TabGrid, type Tabs } from "./books";
import { driveReady, googleReady, readConfig, type AppConfig } from "./config";
import { londonToday } from "./dates";
import { demoBooks } from "./demo";
import { friendlyGoogleError } from "./errors";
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

type Cache = { at: number; payload: BooksPayload; syncedAt: string };
let booksCache: Cache | null = null;

function authClient(config: AppConfig) {
  return new google.auth.JWT({
    email: config.clientEmail,
    key: config.privateKey,
    scopes: ["https://www.googleapis.com/auth/spreadsheets", "https://www.googleapis.com/auth/drive"],
  });
}

function sheetsApi(config: AppConfig) {
  return google.sheets({ version: "v4", auth: authClient(config) });
}

function driveApi(config: AppConfig) {
  return google.drive({ version: "v3", auth: authClient(config) });
}

async function readTabs(config: AppConfig): Promise<Tabs> {
  const sheets = sheetsApi(config);
  const ranges = Object.values(RANGES);
  const [raw, formatted] = await Promise.all([
    sheets.spreadsheets.values.batchGet({
      spreadsheetId: config.spreadsheetId,
      ranges,
      valueRenderOption: "UNFORMATTED_VALUE",
      dateTimeRenderOption: "SERIAL_NUMBER",
    }),
    sheets.spreadsheets.values.batchGet({
      spreadsheetId: config.spreadsheetId,
      ranges,
      valueRenderOption: "FORMATTED_VALUE",
    }),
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

export async function loadBooks(fresh = false): Promise<BooksResult> {
  const config = readConfig();
  if (!googleReady(config)) {
    const today = londonToday();
    return { payload: demoBooks(today), source: "demo", syncedAt: new Date().toISOString() };
  }
  if (!fresh && booksCache && Date.now() - booksCache.at < BOOKS_TTL_MS) {
    return { payload: booksCache.payload, source: "live", syncedAt: booksCache.syncedAt };
  }
  try {
    const tabs = await readTabs(config);
    const payload = buildPayload(tabs, {
      today: londonToday(),
      budgetBase: config.budgetBase,
      budgetBonus: config.budgetBonus,
      budgetEvery: config.budgetEvery,
    });
    const syncedAt = new Date().toISOString();
    booksCache = { at: Date.now(), payload, syncedAt };
    const warning = payload.warnings.length ? payload.warnings.join(" ") : undefined;
    return { payload, source: "live", syncedAt, warning };
  } catch (err) {
    throw new Error(friendlyGoogleError(err));
  }
}

export function clearBooksCache() {
  booksCache = null;
}

async function sheetTitles(config: AppConfig): Promise<string[]> {
  const sheets = sheetsApi(config);
  const meta = await sheets.spreadsheets.get({
    spreadsheetId: config.spreadsheetId,
    fields: "sheets.properties.title",
  });
  return (meta.data.sheets || []).map((sheet) => sheet.properties?.title || "").filter(Boolean);
}

async function ensureNotesSheet(config: AppConfig) {
  const titles = await sheetTitles(config);
  if (titles.includes("Notes")) return;
  const sheets = sheetsApi(config);
  await sheets.spreadsheets.batchUpdate({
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
  });
}

async function writeNotes(config: AppConfig, notes: Note[]) {
  const sheets = sheetsApi(config);
  await sheets.spreadsheets.values.clear({
    spreadsheetId: config.spreadsheetId,
    range: "Notes!A:G",
  });
  await sheets.spreadsheets.values.update({
    spreadsheetId: config.spreadsheetId,
    range: "Notes!A1",
    valueInputOption: "RAW",
    requestBody: {
      values: [[...NOTE_HEADERS], ...notes.map(noteToRow)],
    },
  });
}

export async function loadNotes(): Promise<{ notes: Note[]; source: "live" | "demo" }> {
  const config = readConfig();
  if (!googleReady(config)) return { notes: [], source: "demo" };
  try {
    await ensureNotesSheet(config);
    const sheets = sheetsApi(config);
    const res = await sheets.spreadsheets.values.get({
      spreadsheetId: config.spreadsheetId,
      range: "Notes!A1:G",
      valueRenderOption: "FORMATTED_VALUE",
    });
    const display = ((res.data.values || []) as unknown[][]).map((row) => row.map((cell) => String(cell ?? "")));
    if (!display.length) {
      await writeNotes(config, []);
      return { notes: [], source: "live" };
    }
    return { notes: parseNotes(display), source: "live" };
  } catch (err) {
    throw new Error(friendlyGoogleError(err));
  }
}

export async function saveNotes(notes: Note[]): Promise<Note[]> {
  const config = readConfig();
  if (!googleReady(config)) return notes;
  try {
    await ensureNotesSheet(config);
    await writeNotes(config, notes);
    return notes;
  } catch (err) {
    throw new Error(friendlyGoogleError(err));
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

async function listNames(config: AppConfig, parentId: string): Promise<string[]> {
  const drive = driveApi(config);
  const names: string[] = [];
  let pageToken: string | undefined;
  do {
    const res = await drive.files.list({
      q: `'${parentId}' in parents and trashed = false`,
      fields: "nextPageToken, files(id, name)",
      pageSize: 200,
      pageToken,
      supportsAllDrives: true,
      includeItemsFromAllDrives: true,
    });
    for (const file of res.data.files || []) {
      if (file.name) names.push(file.name);
    }
    pageToken = res.data.nextPageToken || undefined;
  } while (pageToken);
  return names;
}

async function parentName(config: AppConfig, parentId: string): Promise<string> {
  const drive = driveApi(config);
  const meta = await drive.files.get({
    fileId: parentId,
    fields: "id, name",
    supportsAllDrives: true,
  });
  return meta.data.name || "";
}

async function trashQuietly(config: AppConfig, ids: string[]) {
  const drive = driveApi(config);
  for (const id of ids) {
    try {
      await drive.files.update({
        fileId: id,
        supportsAllDrives: true,
        requestBody: { trashed: true },
      });
    } catch {
      /* best effort */
    }
  }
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

  const created: string[] = [];
  try {
    const drive = driveApi(config);
    const folders: PendingUpload["folders"] = [];
    for (const plan of plans) {
      if (!plan.folderId) throw new Error("A destination folder is not configured.");
      const name = await parentName(config, plan.folderId);
      const problem = assertSafeDestination(plan.folderId, name, allowed);
      if (problem) throw new Error(problem);
      if (name === POSTED_FOLDER_NAME) throw new Error("Refusing to put anything in the Posted folder.");
      const existing = await listNames(config, plan.folderId);
      const childName = uniqueName(existing, folderName);
      if (isPostedName(childName)) throw new Error("Refusing to create a folder named Posted.");
      const child = await drive.files.create({
        supportsAllDrives: true,
        fields: "id, webViewLink",
        requestBody: {
          name: childName,
          mimeType: "application/vnd.google-apps.folder",
          parents: [plan.folderId],
        },
      });
      const id = child.data.id;
      if (!id) throw new Error("Drive did not return the new folder.");
      created.push(id);
      await drive.files.create({
        supportsAllDrives: true,
        requestBody: { name: "_uploading.txt", parents: [id] },
        media: {
          mimeType: "text/plain",
          body: Readable.from(
            Buffer.from(
              "Upload in progress. If details.json is missing, this send did not finish. You can delete this folder.",
            ),
          ),
        },
      });
      folders.push({
        id,
        url: child.data.webViewLink || "",
        label: plan.label,
        name: childName,
        platforms: plan.platforms,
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
    throw new Error(friendlyGoogleError(err));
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
    const drive = driveApi(config);
    for (const folder of pending.folders) {
      const existing = await drive.files.list({
        q: `'${folder.id}' in parents and name = '${name}' and trashed = false`,
        fields: "files(id)",
        supportsAllDrives: true,
        includeItemsFromAllDrives: true,
      });
      const media = { mimeType: "image/jpeg", body: Readable.from(Buffer.from(bytes)) };
      const found = existing.data.files?.[0]?.id;
      if (found) {
        await drive.files.update({ fileId: found, supportsAllDrives: true, media });
      } else {
        await drive.files.create({
          supportsAllDrives: true,
          requestBody: { name, parents: [folder.id] },
          media,
          fields: "id",
        });
      }
    }
    return { name, demo: false };
  } catch (err) {
    throw new Error(friendlyGoogleError(err));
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
      await writeText(config, folder.id, "details.json", json, "application/json");
      await writeText(config, folder.id, "details.txt", text, "text/plain");
      await removeNamed(config, folder.id, "_uploading.txt");
    }
    return { demo: false, uploadedAt, folders: pending.folders };
  } catch (err) {
    if (err instanceof Error && /Photos did not all arrive/.test(err.message)) throw err;
    throw new Error(friendlyGoogleError(err));
  }
}

async function writeText(config: AppConfig, folderId: string, name: string, text: string, mime: string) {
  const drive = driveApi(config);
  const existing = await drive.files.list({
    q: `'${folderId}' in parents and name = '${name}' and trashed = false`,
    fields: "files(id)",
    supportsAllDrives: true,
    includeItemsFromAllDrives: true,
  });
  const media = { mimeType: mime, body: Readable.from(Buffer.from(text)) };
  const found = existing.data.files?.[0]?.id;
  if (found) {
    await drive.files.update({ fileId: found, supportsAllDrives: true, media });
    return;
  }
  await drive.files.create({
    supportsAllDrives: true,
    requestBody: { name, parents: [folderId] },
    media,
    fields: "id",
  });
}

async function removeNamed(config: AppConfig, folderId: string, name: string) {
  const drive = driveApi(config);
  const existing = await drive.files.list({
    q: `'${folderId}' in parents and name = '${name}' and trashed = false`,
    fields: "files(id)",
    supportsAllDrives: true,
    includeItemsFromAllDrives: true,
  });
  for (const file of existing.data.files || []) {
    if (!file.id) continue;
    await drive.files.update({
      fileId: file.id,
      supportsAllDrives: true,
      requestBody: { trashed: true },
    });
  }
}
