import { authState } from './config';
import { londonStamp } from './dates';
import { loadBooks } from './load-books';
import {
  assertDestination,
  assertUploadFolder,
  createChildFolder,
  listChildNames,
  removeDriveFile,
  trashUploadFolder,
  writeDriveFile,
} from './google';
import { readToken, signToken } from './session';
import type { InventoryRow } from './types';
import {
  MAX_PHOTO_BYTES,
  POSTED_FOLDER_NAME,
  buildDetails,
  buildFolderName,
  expectedPhotoNames,
  formatDetailsText,
  isJpeg,
  missingPhotoNames,
  planDestinations,
  uniqueName,
  validateSubmission,
  type DetailsFile,
  type UploadInput,
  type UploadValue,
} from './upload-plan';

export type UploadDestination = {
  key: string;
  label: string;
  platforms: string[];
  folderId: string;
  folderUrl: string;
  folderName: string;
  priceGbp: number;
  priceLabel: string;
};

export type UploadToken = {
  exp: number;
  demo: boolean;
  expectedPhotos: number;
  title: string;
  sku: string;
  vintedPriceGbp: number;
  depopPriceGbp: number;
  vintedPriceLabel: string;
  depopPriceLabel: string;
  size: string;
  gender: string;
  condition: string;
  conditionNote: string;
  category: string;
  platforms: string[];
  authenticity: string[];
  destinations: UploadDestination[];
  matchedRow: DetailsFile['matchedRow'];
};

function secret(): string {
  const auth = authState();
  if (auth.mode === 'misconfigured') throw new Error(auth.message);
  return auth.secret;
}

function publicDestination(dest: UploadDestination) {
  return { label: dest.label, url: dest.folderUrl, folderName: dest.folderName, price: dest.priceLabel };
}

export async function startUpload(input: UploadInput) {
  const checked = validateSubmission(input);
  if ('error' in checked) throw new Error(checked.error);
  const value = checked.value;
  const books = await loadBooks(true);
  const item = books.inventory.find((row) => row.rowNumber === value.rowNumber);
  if (!item || item.sku !== value.expectedSku) {
    throw new Error('That pair changed or is not on hand. Refresh and pick it again.');
  }
  if (item.statusClass === 'sold' || /sold|posted/i.test(item.status)) {
    throw new Error('That pair is not available to upload.');
  }
  const matchedRow = matched(item);
  const auth = authState();
  if (auth.mode === 'demo') {
    const token = signToken(tokenBody(value, [], matchedRow, true), secret());
    return {
      ok: true as const,
      demo: true,
      token,
      folderName: buildFolderName({ sku: item.sku, title: value.title, price: value.vintedPriceLabel, condition: value.condition }),
      depopPrice: value.depopPriceLabel,
      destinations: [],
    };
  }
  if (auth.mode !== 'live') throw new Error(auth.message);
  const google = auth.google;
  const plans = planDestinations(value.platforms, {
    ebayDepop: google.ebayDepopFolderId,
    vinted: google.vintedFolderId,
  });
  const allowed = [google.ebayDepopFolderId, google.vintedFolderId];
  const created: string[] = [];
  try {
    const destinations: UploadDestination[] = [];
    for (const plan of plans) {
      if (!plan.folderId) throw new Error('A destination folder is not configured.');
      await assertDestination(google, plan.folderId, allowed);
      const existing = await listChildNames(google, plan.folderId);
      const priceLabel = plan.priceKind === 'depop' ? value.depopPriceLabel : value.vintedPriceLabel;
      const priceGbp = plan.priceKind === 'depop' ? value.depopPriceGbp : value.vintedPriceGbp;
      const baseName = buildFolderName({ sku: item.sku, title: value.title, price: priceLabel, condition: value.condition });
      if (baseName === POSTED_FOLDER_NAME) throw new Error('Refusing to create a folder named Posted.');
      const name = uniqueName(existing, baseName);
      const folder = await createChildFolder(google, plan.folderId, name);
      created.push(folder.id);
      await assertUploadFolder(google, folder.id, allowed);
      await writeDriveFile(
        google,
        folder.id,
        '_uploading.txt',
        'text/plain',
        Buffer.from('Upload in progress. If details.json is missing, this send did not finish. You can delete this folder.\n')
      );
      destinations.push({
        key: plan.key,
        label: plan.label,
        platforms: plan.platforms,
        folderId: folder.id,
        folderUrl: folder.url,
        folderName: folder.name,
        priceGbp,
        priceLabel,
      });
    }
    const token = signToken(tokenBody(value, destinations, matchedRow, false), secret());
    return { ok: true as const, demo: false, token, folderName: destinations[0]?.folderName || '', depopPrice: value.depopPriceLabel, destinations: destinations.map(publicDestination) };
  } catch (err) {
    for (const id of created) await trashUploadFolder(google, id, allowed);
    throw err;
  }
}

function matched(item: InventoryRow): DetailsFile['matchedRow'] {
  const cells: Record<string, string> = {
    SKU: item.sku,
    ITEM: item.item,
    STATUS: item.status,
  };
  if (item.cost != null) cells.COST = String(item.cost);
  if (item.size) cells.SIZE = item.size;
  if (item.gender) cells.GENDER = item.gender;
  if (item.platform) cells.PLATFORM = item.platform;
  return { sheet: 'Inventory Tracker', rowNumber: item.rowNumber, sku: item.sku, item: item.item, size: item.size, status: item.status, cells };
}

function tokenBody(value: UploadValue, destinations: UploadDestination[], matchedRow: DetailsFile['matchedRow'], demo: boolean): UploadToken {
  return {
    exp: Date.now() + 2 * 60 * 60 * 1000,
    demo,
    expectedPhotos: value.photoCount,
    title: value.title,
    sku: value.expectedSku,
    vintedPriceGbp: value.vintedPriceGbp,
    depopPriceGbp: value.depopPriceGbp,
    vintedPriceLabel: value.vintedPriceLabel,
    depopPriceLabel: value.depopPriceLabel,
    size: value.size,
    gender: value.gender,
    condition: value.condition,
    conditionNote: value.conditionNote,
    category: value.category,
    platforms: value.platforms,
    authenticity: value.authenticity,
    destinations,
    matchedRow,
  };
}

function openToken(token: string): UploadToken {
  const parsed = readToken<UploadToken>(token, secret());
  if (!parsed || parsed.exp < Date.now() || !parsed.expectedPhotos) {
    throw new Error('The upload session expired. Send the photos again.');
  }
  return parsed;
}

export async function addUploadPhoto(token: string, index: number, bytes: Buffer) {
  const pending = openToken(token);
  if (!Number.isInteger(index) || index < 1 || index > pending.expectedPhotos) throw new Error('Photo number is out of range.');
  if (!isJpeg(bytes)) throw new Error('A photo was not a JPEG. Add it again.');
  if (bytes.length > MAX_PHOTO_BYTES) throw new Error('A photo is still too large after compressing. Remove it and try again.');
  if (pending.demo) return { ok: true as const, demo: true, name: `${String(index).padStart(2, '0')}.jpg` };
  const auth = authState();
  if (auth.mode !== 'live') throw new Error('Upload is not connected to Drive.');
  const allowed = [auth.google.ebayDepopFolderId, auth.google.vintedFolderId];
  const name = `${String(index).padStart(2, '0')}.jpg`;
  for (const dest of pending.destinations) {
    await assertUploadFolder(auth.google, dest.folderId, allowed);
    await writeDriveFile(auth.google, dest.folderId, name, 'image/jpeg', bytes);
  }
  return { ok: true as const, demo: false, name };
}

export async function finishUpload(token: string) {
  const pending = openToken(token);
  if (pending.demo) {
    return {
      ok: true as const,
      demo: true,
      message: 'Demo mode: nothing was saved to Drive.',
      destinations: [],
    };
  }
  const auth = authState();
  if (auth.mode !== 'live') throw new Error('Upload is not connected to Drive.');
  const allowed = [auth.google.ebayDepopFolderId, auth.google.vintedFolderId];
  const expected = expectedPhotoNames(pending.expectedPhotos);
  const uploadedAt = londonStamp();
  for (const dest of pending.destinations) {
    await assertUploadFolder(auth.google, dest.folderId, allowed);
    const names = (await listChildNames(auth.google, dest.folderId)).filter((name) => /^\d+\.jpg$/i.test(name));
    const missing = missingPhotoNames(names, expected);
    if (missing.length) throw new Error(`Photos did not all arrive (${missing.join(', ')}). Nothing was marked ready.`);
  }
  for (const dest of pending.destinations) {
    const details = buildDetails({
      sku: pending.sku,
      title: pending.title,
      priceGbp: dest.priceGbp,
      price: dest.priceLabel,
      vintedPriceGbp: pending.vintedPriceGbp,
      depopPriceGbp: pending.depopPriceGbp,
      size: pending.size,
      gender: pending.gender,
      condition: pending.condition,
      conditionNote: pending.conditionNote,
      category: pending.category,
      platforms: dest.platforms,
      uploadedAtLondon: uploadedAt,
      photoFiles: expected,
      destinations: pending.destinations.map((item) => ({
        label: item.label,
        platforms: item.platforms,
        folderId: item.folderId,
        folderUrl: item.folderUrl,
        folderName: item.folderName,
      })),
      matchedRow: pending.matchedRow,
      authenticity: pending.authenticity,
    });
    await writeDriveFile(auth.google, dest.folderId, 'details.json', 'application/json', Buffer.from(JSON.stringify(details, null, 2)));
    await writeDriveFile(auth.google, dest.folderId, 'details.txt', 'text/plain', Buffer.from(formatDetailsText(details)));
    await removeDriveFile(auth.google, dest.folderId, '_uploading.txt');
  }
  return {
    ok: true as const,
    demo: false,
    message: 'Photos are in Drive.',
    destinations: pending.destinations.map(publicDestination),
  };
}

export async function abortUpload(token: string) {
  if (!token) return { ok: true as const };
  let pending: UploadToken | null = null;
  try {
    pending = openToken(token);
  } catch {
    pending = null;
  }
  if (!pending || pending.demo) return { ok: true as const };
  const auth = authState();
  if (auth.mode !== 'live') return { ok: true as const };
  const allowed = [auth.google.ebayDepopFolderId, auth.google.vintedFolderId];
  for (const dest of pending.destinations) await trashUploadFolder(auth.google, dest.folderId, allowed);
  return { ok: true as const };
}
