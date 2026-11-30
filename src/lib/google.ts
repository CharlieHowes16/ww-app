import { Readable } from 'stream';
import { google } from 'googleapis';
import type { GoogleConfig } from './config';
import { londonIso } from './dates';
import { NOTE_HEADERS, parseNotes } from './notes-model';
import type { SheetTab } from './parse-sheet';
import type { Note } from './types';
import { POSTED_FOLDER_NAME, assertChildFolderSafe, assertSafeDestination } from './upload-plan';

const NOTES_TAB = 'Notes';

function clients(cfg: GoogleConfig) {
  const auth = new google.auth.JWT({
    email: cfg.email,
    key: cfg.key,
    scopes: ['https://www.googleapis.com/auth/spreadsheets', 'https://www.googleapis.com/auth/drive'],
  });
  return {
    sheets: google.sheets({ version: 'v4', auth }),
    drive: google.drive({ version: 'v3', auth }),
  };
}

function quoteSheet(name: string): string {
  return `'${name.replace(/'/g, "''")}'`;
}

function quoteQuery(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

function googleMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

export async function readSpreadsheet(cfg: GoogleConfig): Promise<Record<string, SheetTab>> {
  const { sheets } = clients(cfg);
  let titles: string[] = [];
  try {
    const meta = await sheets.spreadsheets.get({
      spreadsheetId: cfg.spreadsheetId,
      fields: 'sheets.properties.title',
    });
    titles = (meta.data.sheets || []).map((sheet) => sheet.properties?.title || '').filter(Boolean);
  } catch (err) {
    console.error('Could not open spreadsheet:', googleMessage(err));
    throw new Error('Could not open WW Bookkeeping. Share the spreadsheet with the service account email as Editor.');
  }
  if (!titles.length) return {};
  const ranges = titles.map((name) => `${quoteSheet(name)}!A1:AD1000`);
  let raw;
  let formatted;
  try {
    [raw, formatted] = await Promise.all([
      sheets.spreadsheets.values.batchGet({
        spreadsheetId: cfg.spreadsheetId,
        ranges,
        valueRenderOption: 'UNFORMATTED_VALUE',
        dateTimeRenderOption: 'SERIAL_NUMBER',
      }),
      sheets.spreadsheets.values.batchGet({
        spreadsheetId: cfg.spreadsheetId,
        ranges,
        valueRenderOption: 'FORMATTED_VALUE',
        dateTimeRenderOption: 'FORMATTED_STRING',
      }),
    ]);
  } catch (err) {
    console.error('Could not read spreadsheet:', googleMessage(err));
    throw new Error('Could not read WW Bookkeeping. Check that the service account can open the sheet.');
  }
  const tabs: Record<string, SheetTab> = {};
  titles.forEach((title, index) => {
    const values = raw.data.valueRanges?.[index]?.values || [];
    const shown = formatted.data.valueRanges?.[index]?.values || [];
    const height = Math.max(values.length, shown.length);
    const aligned: unknown[][] = [];
    const display: string[][] = [];
    for (let r = 0; r < height; r += 1) {
      const valueRow = values[r] || [];
      const displayRow = shown[r] || [];
      const width = Math.max(valueRow.length, displayRow.length);
      aligned.push(Array.from({ length: width }, (_, c) => valueRow[c] ?? ''));
      display.push(Array.from({ length: width }, (_, c) => String(displayRow[c] ?? '').trim()));
    }
    tabs[title] = { values: aligned, display };
  });
  return tabs;
}

async function notesSheetId(cfg: GoogleConfig): Promise<number | null> {
  const { sheets } = clients(cfg);
  const meta = await sheets.spreadsheets.get({
    spreadsheetId: cfg.spreadsheetId,
    fields: 'sheets.properties(title,sheetId)',
  });
  const found = (meta.data.sheets || []).find((sheet) => sheet.properties?.title === NOTES_TAB);
  return found?.properties?.sheetId ?? null;
}

async function readNotesGrid(cfg: GoogleConfig): Promise<string[][]> {
  const { sheets } = clients(cfg);
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: cfg.spreadsheetId,
    range: `${quoteSheet(NOTES_TAB)}!A1:F1000`,
    valueRenderOption: 'FORMATTED_VALUE',
  });
  return (res.data.values || []).map((row) => (row || []).map((cell) => String(cell ?? '').trim()));
}

async function writeNoteHeaders(cfg: GoogleConfig): Promise<void> {
  const { sheets } = clients(cfg);
  await sheets.spreadsheets.values.update({
    spreadsheetId: cfg.spreadsheetId,
    range: `${quoteSheet(NOTES_TAB)}!A1:F1`,
    valueInputOption: 'RAW',
    requestBody: { values: [[...NOTE_HEADERS]] },
  });
}

export async function ensureNotesSheet(cfg: GoogleConfig): Promise<void> {
  const { sheets } = clients(cfg);
  let id = await notesSheetId(cfg);
  if (id == null) {
    try {
      await sheets.spreadsheets.batchUpdate({
        spreadsheetId: cfg.spreadsheetId,
        requestBody: {
          requests: [{ addSheet: { properties: { title: NOTES_TAB, gridProperties: { frozenRowCount: 1 } } } }],
        },
      });
    } catch (err) {
      id = await notesSheetId(cfg);
      if (id == null) {
        console.error('Could not add Notes tab:', googleMessage(err));
        throw new Error('Could not create the Notes tab. Share the spreadsheet with the service account as Editor.');
      }
    }
    await writeNoteHeaders(cfg);
    return;
  }
  const grid = await readNotesGrid(cfg);
  if (!grid.length || grid[0].every((cell) => !cell)) await writeNoteHeaders(cfg);
}

export async function listNotes(cfg: GoogleConfig): Promise<Note[]> {
  try {
    await ensureNotesSheet(cfg);
    const grid = await readNotesGrid(cfg);
    const parsed = parseNotes(grid);
    if ('error' in parsed) throw new Error(parsed.error);
    return parsed.notes;
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('A Notes tab')) throw err;
    console.error('Notes read failed:', googleMessage(err));
    throw new Error('Could not read notes. Share the spreadsheet with the service account as Editor.');
  }
}

async function noteRow(cfg: GoogleConfig, id: string): Promise<{ sheetId: number; rowNumber: number; row: string[] }> {
  const sheetId = await notesSheetId(cfg);
  if (sheetId == null) throw new Error('The Notes tab is missing.');
  const grid = await readNotesGrid(cfg);
  for (let i = 1; i < grid.length; i += 1) {
    if ((grid[i][0] || '') === id) return { sheetId, rowNumber: i + 1, row: grid[i] };
  }
  throw new Error('That note is no longer in the sheet. Refresh and try again.');
}

export async function createNote(cfg: GoogleConfig, category: string, text: string): Promise<Note[]> {
  await ensureNotesSheet(cfg);
  const { sheets } = clients(cfg);
  const stamp = londonIso();
  await sheets.spreadsheets.values.append({
    spreadsheetId: cfg.spreadsheetId,
    range: `${quoteSheet(NOTES_TAB)}!A:F`,
    valueInputOption: 'RAW',
    insertDataOption: 'INSERT_ROWS',
    requestBody: { values: [[crypto.randomUUID(), stamp, stamp, category, text, 'FALSE']] },
  });
  return listNotes(cfg);
}

export async function updateNote(cfg: GoogleConfig, id: string, patch: { text?: string; category?: string; done?: boolean }): Promise<Note[]> {
  const found = await noteRow(cfg, id);
  const row = [...found.row];
  while (row.length < 6) row.push('');
  const stamp = londonIso();
  if (patch.category != null) row[3] = patch.category;
  if (patch.text != null) row[4] = patch.text;
  if (patch.done != null) row[5] = patch.done ? 'TRUE' : 'FALSE';
  row[2] = stamp;
  const { sheets } = clients(cfg);
  await sheets.spreadsheets.values.update({
    spreadsheetId: cfg.spreadsheetId,
    range: `${quoteSheet(NOTES_TAB)}!A${found.rowNumber}:F${found.rowNumber}`,
    valueInputOption: 'RAW',
    requestBody: { values: [row.slice(0, 6)] },
  });
  return listNotes(cfg);
}

export async function deleteNote(cfg: GoogleConfig, id: string): Promise<Note[]> {
  const found = await noteRow(cfg, id);
  if (found.rowNumber < 2) throw new Error('The header row cannot be deleted.');
  const { sheets } = clients(cfg);
  await sheets.spreadsheets.batchUpdate({
    spreadsheetId: cfg.spreadsheetId,
    requestBody: {
      requests: [{
        deleteDimension: {
          range: { sheetId: found.sheetId, dimension: 'ROWS', startIndex: found.rowNumber - 1, endIndex: found.rowNumber },
        },
      }],
    },
  });
  return listNotes(cfg);
}

export function driveClient(cfg: GoogleConfig) {
  return clients(cfg).drive;
}

export async function assertDestination(cfg: GoogleConfig, folderId: string, allowedIds: string[]): Promise<void> {
  const drive = driveClient(cfg);
  let name = '';
  let id = folderId;
  try {
    const meta = await drive.files.get({ fileId: folderId, fields: 'id, name', supportsAllDrives: true });
    name = meta.data.name || '';
    id = meta.data.id || folderId;
  } catch (err) {
    console.error('Destination folder:', googleMessage(err));
    throw new Error('Could not open a destination folder. Share it with the service account as Editor.');
  }
  if (name === POSTED_FOLDER_NAME) throw new Error('Refusing to put anything in the Posted folder.');
  const problem = assertSafeDestination(id, name, allowedIds);
  if (problem) throw new Error(problem);
}

export async function listChildNames(cfg: GoogleConfig, parentId: string): Promise<string[]> {
  const drive = driveClient(cfg);
  const names: string[] = [];
  let pageToken: string | undefined;
  do {
    const res = await drive.files.list({
      q: `'${quoteQuery(parentId)}' in parents and trashed = false`,
      fields: 'nextPageToken, files(name)',
      pageSize: 200,
      supportsAllDrives: true,
      includeItemsFromAllDrives: true,
      pageToken,
    });
    for (const file of res.data.files || []) if (file.name) names.push(file.name);
    pageToken = res.data.nextPageToken || undefined;
  } while (pageToken);
  return names;
}

export async function createChildFolder(cfg: GoogleConfig, parentId: string, name: string): Promise<{ id: string; name: string; url: string }> {
  const drive = driveClient(cfg);
  const res = await drive.files.create({
    requestBody: { name, mimeType: 'application/vnd.google-apps.folder', parents: [parentId] },
    fields: 'id, name, webViewLink',
    supportsAllDrives: true,
  });
  const id = res.data.id || '';
  return {
    id,
    name: res.data.name || name,
    url: res.data.webViewLink || (id ? `https://drive.google.com/drive/folders/${id}` : ''),
  };
}

export async function assertUploadFolder(cfg: GoogleConfig, folderId: string, allowedParentIds: string[]): Promise<void> {
  const drive = driveClient(cfg);
  const meta = await drive.files.get({ fileId: folderId, fields: 'id, name, parents', supportsAllDrives: true });
  const parentId = meta.data.parents?.[0] || '';
  if (!parentId) throw new Error('Upload folder has no parent. Stopped.');
  const parent = await drive.files.get({ fileId: parentId, fields: 'id, name', supportsAllDrives: true });
  const problem = assertChildFolderSafe(meta.data.name || '', parent.data.id || parentId, parent.data.name || '', allowedParentIds);
  if (problem) throw new Error(problem);
}

export async function removeDriveFile(cfg: GoogleConfig, folderId: string, name: string): Promise<void> {
  const drive = driveClient(cfg);
  const existing = await drive.files.list({
    q: `'${quoteQuery(folderId)}' in parents and name = '${quoteQuery(name)}' and trashed = false`,
    fields: 'files(id)',
    supportsAllDrives: true,
    includeItemsFromAllDrives: true,
  });
  for (const file of existing.data.files || []) {
    if (!file.id) continue;
    await drive.files.update({ fileId: file.id, requestBody: { trashed: true }, supportsAllDrives: true });
  }
}

export async function writeDriveFile(cfg: GoogleConfig, folderId: string, name: string, mimeType: string, body: Buffer): Promise<void> {
  const drive = driveClient(cfg);
  const existing = await drive.files.list({
    q: `'${quoteQuery(folderId)}' in parents and name = '${quoteQuery(name)}' and trashed = false`,
    fields: 'files(id)',
    supportsAllDrives: true,
    includeItemsFromAllDrives: true,
  });
  for (const file of existing.data.files || []) {
    if (!file.id) continue;
    await drive.files.update({ fileId: file.id, requestBody: { trashed: true }, supportsAllDrives: true });
  }
  await drive.files.create({
    requestBody: { name, parents: [folderId] },
    media: { mimeType, body: Readable.from(body) },
    fields: 'id',
    supportsAllDrives: true,
  });
}

export async function trashUploadFolder(cfg: GoogleConfig, folderId: string, allowedParentIds: string[]): Promise<void> {
  try {
    await assertUploadFolder(cfg, folderId, allowedParentIds);
    const drive = driveClient(cfg);
    await drive.files.update({ fileId: folderId, requestBody: { trashed: true }, supportsAllDrives: true });
  } catch (err) {
    console.error('Did not trash folder:', googleMessage(err));
  }
}
