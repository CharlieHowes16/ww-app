/** Folder names, photo order, and upload checks. No network calls, so tests can run them directly. */

export const SELLING_PRICE_NOTE =
  'priceGbp is the selling price for this destination folder. vintedPriceGbp and depopPriceGbp are both included. COST in the spreadsheet is what was paid, not the listing price.';

export const CATEGORIES = ['Trainers', 'Boots', 'Sandals', 'Slides', 'Other'];
export const CONDITIONS = ['New with tags', 'New without tags', 'Very good', 'Good', 'Satisfactory'];
export const GENDERS = ["Men's", "Women's"] as const;
export const MAX_PHOTOS = 20;
export const MAX_PHOTO_BYTES = 2_500_000;
export const POSTED_FOLDER_NAME = 'Posted';

export const AUTHENTICITY = [
  { id: 'outsole', label: 'Outsole' },
  { id: 'insole', label: 'Insole' },
  { id: 'size', label: 'Size label' },
] as const;

export function ukSizeOptions(min = 3, max = 13): string[] {
  const sizes: string[] = [];
  for (let step = min * 2; step <= max * 2; step += 1) {
    const n = step / 2;
    sizes.push(`UK ${n % 1 === 0 ? String(n) : n.toFixed(1)}`);
  }
  return sizes;
}

export function parseSize(value: unknown): string {
  const raw = String(value || '').replace(/\u00a0/g, ' ').trim();
  if (!raw) return '';
  let num = '';
  const re = /uk\s*(\d{1,2}(?:\.\d+)?)(?!\d)/gi;
  let match: RegExpExecArray | null;
  while ((match = re.exec(raw))) num = match[1];
  if (!num && /^\d{1,2}(?:\.\d+)?$/.test(raw)) num = raw;
  if (!num) return '';
  const n = Number(num);
  if (!Number.isFinite(n) || n < 1 || n > 20) return '';
  const rounded = Math.round(n * 10) / 10;
  return `UK ${rounded % 1 === 0 ? String(rounded) : String(rounded)}`;
}

export function formatPriceForFolder(price: number | string): string {
  const raw = typeof price === 'number' ? String(price) : String(price ?? '');
  const cleaned = raw.replace(/[£,\s]/g, '');
  if (!/^\d+(?:\.\d{1,2})?$/.test(cleaned)) {
    throw new Error('Enter a price in pounds, such as 45 or 45.50.');
  }
  const n = Number(cleaned);
  if (!Number.isFinite(n) || n <= 0 || n > 100000) {
    throw new Error('Enter a price greater than zero.');
  }
  return n.toFixed(2).replace(/\.00$/, '');
}

export function sanitizeFolderPart(value: unknown): string {
  return String(value || '')
    .replace(/[\\/:*?"<>|]/g, ' ')
    .replace(/[\u0000-\u001f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[. ]+$/g, '');
}

export function buildFolderName(parts: { sku?: string; title?: string; price: number | string; condition?: string }): string {
  const sku = sanitizeFolderPart(parts.sku);
  const condition = sanitizeFolderPart(parts.condition);
  let title = sanitizeFolderPart(parts.title);
  const price = formatPriceForFolder(parts.price);
  if (!title) throw new Error('Use a title with letters or numbers.');
  if (!condition) throw new Error('Choose a condition.');
  const suffix = `-${price}-${condition}`;
  const prefix = sku ? `${sku}-` : '';
  const room = 180 - prefix.length - suffix.length;
  if (room < 3) throw new Error('The folder name is too long.');
  if (title.length > room) title = title.slice(0, room).replace(/[\s-]+$/g, '');
  return `${prefix}${title}${suffix}`;
}

export function photoFileName(index: number): string {
  if (!Number.isInteger(index) || index < 1) throw new Error('Photo number is invalid.');
  return `${String(index).padStart(2, '0')}.jpg`;
}

export function expectedPhotoNames(count: number): string[] {
  const names: string[] = [];
  for (let i = 1; i <= count; i += 1) names.push(photoFileName(i));
  return names;
}

export function missingPhotoNames(actualNames: string[], expectedNames: string[]): string[] {
  const have = new Set(actualNames.map((name) => name.toLowerCase()));
  return expectedNames.filter((name) => !have.has(name.toLowerCase()));
}

export function isJpeg(bytes: Uint8Array): boolean {
  return bytes.length >= 100 && bytes[0] === 0xff && bytes[1] === 0xd8;
}

export function canonicalPlatform(name: string): 'eBay' | 'Depop' | 'Vinted' | '' {
  const key = String(name || '').trim().toLowerCase();
  if (key === 'ebay') return 'eBay';
  if (key === 'depop') return 'Depop';
  if (key === 'vinted') return 'Vinted';
  return '';
}

export function normalisePlatforms(list: string[]): Array<'eBay' | 'Depop' | 'Vinted'> {
  const found = new Set<string>();
  for (const name of list || []) {
    const canon = canonicalPlatform(name);
    if (canon) found.add(canon);
  }
  return (['eBay', 'Depop', 'Vinted'] as const).filter((name) => found.has(name));
}

export type DestinationPlan = {
  key: 'ebay-depop' | 'vinted';
  label: string;
  folderId: string;
  platforms: Array<'eBay' | 'Depop' | 'Vinted'>;
  priceKind: 'depop' | 'vinted';
};

export function planDestinations(
  platforms: string[],
  folderIds: { ebayDepop?: string; vinted?: string }
): DestinationPlan[] {
  const names = normalisePlatforms(platforms);
  const plans: DestinationPlan[] = [];
  const shared = names.filter((name) => name === 'eBay' || name === 'Depop');
  if (shared.length) {
    plans.push({
      key: 'ebay-depop',
      label: 'eBay & Depop',
      folderId: folderIds.ebayDepop || '',
      platforms: shared,
      priceKind: 'depop',
    });
  }
  if (names.includes('Vinted')) {
    plans.push({
      key: 'vinted',
      label: 'Vinted',
      folderId: folderIds.vinted || '',
      platforms: ['Vinted'],
      priceKind: 'vinted',
    });
  }
  return plans;
}

export function uniqueName(existingNames: string[], baseName: string): string {
  const taken = new Set(existingNames);
  if (!taken.has(baseName)) return baseName;
  let n = 2;
  let candidate = `${baseName} (${n})`;
  while (taken.has(candidate)) {
    n += 1;
    candidate = `${baseName} (${n})`;
  }
  return candidate;
}

export function assertSafeDestination(parentId: string, parentName: string, destinationIds: string[], postedName = POSTED_FOLDER_NAME): string {
  if (String(parentName || '') === postedName) return 'Refusing to put anything in the Posted folder.';
  if (!destinationIds.includes(parentId)) return 'That folder is not an upload destination.';
  return '';
}

export function assertChildFolderSafe(folderName: string, parentId: string, parentName: string, destinationIds: string[]): string {
  if (folderName === POSTED_FOLDER_NAME) return 'Refusing to change the Posted folder.';
  return assertSafeDestination(parentId, parentName, destinationIds);
}

export type UploadInput = {
  title?: string;
  vintedPrice?: number | string;
  size?: string;
  gender?: string;
  condition?: string;
  conditionNote?: string;
  category?: string;
  platforms?: string[];
  photoCount?: number;
  rowNumber?: number;
  sku?: string;
  item?: string;
  authenticity?: string[];
};

export type UploadValue = {
  title: string;
  vintedPriceGbp: number;
  vintedPriceLabel: string;
  depopPriceGbp: number;
  depopPriceLabel: string;
  size: string;
  gender: string;
  condition: string;
  conditionNote: string;
  category: string;
  platforms: Array<'eBay' | 'Depop' | 'Vinted'>;
  photoCount: number;
  rowNumber: number;
  expectedSku: string;
  expectedItem: string;
  authenticity: string[];
};

export function validateSubmission(
  input: UploadInput,
  config?: { sizes?: string[]; maxPhotos?: number }
): { error: string } | { value: UploadValue } {
  const title = String(input.title || '').trim().replace(/\s+/g, ' ');
  if (!title) return { error: 'Enter a title.' };
  if (title.length > 140) return { error: 'Title is too long. Keep it under 140 characters.' };
  if (!sanitizeFolderPart(title)) return { error: 'Use a title with letters or numbers.' };

  let vintedPriceLabel: string;
  try {
    vintedPriceLabel = formatPriceForFolder(input.vintedPrice ?? '');
  } catch (err) {
    return { error: err instanceof Error ? err.message : 'Enter a Vinted price.' };
  }
  const vintedPriceGbp = Number(vintedPriceLabel);
  const depopPriceGbp = Math.max(1, Math.round(vintedPriceGbp * 0.9));
  const depopPriceLabel = formatPriceForFolder(depopPriceGbp);

  const sizes = config?.sizes || ukSizeOptions();
  const size = String(input.size || '').trim();
  if (!size || !sizes.includes(size)) return { error: 'Choose a UK shoe size.' };

  const gender = String(input.gender || '').trim();
  if (!GENDERS.includes(gender as (typeof GENDERS)[number])) return { error: "Choose Men's or Women's." };

  const condition = String(input.condition || '').trim();
  if (!CONDITIONS.includes(condition)) return { error: 'Choose a condition.' };

  const conditionNote = String(input.conditionNote || '').trim();
  if (conditionNote.length > 2000) return { error: 'Flaws and notes are too long.' };

  const category = String(input.category || '').trim();
  if (!CATEGORIES.includes(category)) return { error: 'Choose a category.' };

  const platforms = normalisePlatforms(input.platforms || []);
  if (!platforms.length) return { error: 'Turn on Vinted, Depop, or eBay.' };

  const photoCount = Number(input.photoCount);
  const maxPhotos = config?.maxPhotos || MAX_PHOTOS;
  if (!Number.isInteger(photoCount) || photoCount < 1) return { error: 'Add at least one photo.' };
  if (photoCount > maxPhotos) return { error: `Too many photos. ${maxPhotos} is the limit for one pair.` };

  const rowNumber = Number(input.rowNumber);
  if (!Number.isInteger(rowNumber) || rowNumber < 2) return { error: 'Pick the pair from stock.' };

  const required = AUTHENTICITY.map((item) => item.id);
  const got = new Set(input.authenticity || []);
  if (required.some((id) => !got.has(id))) {
    return { error: 'Tick the authenticity shots: outsole, insole, and size label. Put those photos at the end of the set.' };
  }

  return {
    value: {
      title,
      vintedPriceGbp,
      vintedPriceLabel,
      depopPriceGbp,
      depopPriceLabel,
      size,
      gender,
      condition,
      conditionNote,
      category,
      platforms,
      photoCount,
      rowNumber,
      expectedSku: String(input.sku ?? '').trim(),
      expectedItem: String(input.item || '').trim(),
      authenticity: required.map((id) => AUTHENTICITY.find((item) => item.id === id)?.label || id),
    },
  };
}

export type DetailsFile = {
  sku: string;
  title: string;
  priceGbp: number;
  price: string;
  currency: 'GBP';
  priceNote: string;
  vintedPriceGbp: number;
  depopPriceGbp: number;
  size: string;
  condition: string;
  conditionNote: string;
  category: string;
  platforms: string[];
  botNote: string;
  uploadedAtLondon: string;
  timezone: 'Europe/London';
  photoFiles: string[];
  destinations: Array<{ label: string; platforms: string[]; folderId: string; folderUrl: string; folderName: string }>;
  matchedRow: {
    sheet: string;
    rowNumber: number;
    sku: string;
    item: string;
    size: string;
    status: string;
    cells: Record<string, string>;
  } | null;
  authenticity: string[];
  gender: string;
};

export function buildDetails(input: Partial<DetailsFile> & Pick<DetailsFile, 'priceGbp' | 'vintedPriceGbp' | 'depopPriceGbp'>): DetailsFile {
  return {
    sku: input.sku || '',
    title: input.title || '',
    priceGbp: input.priceGbp,
    price: input.price || formatPriceForFolder(input.priceGbp),
    currency: 'GBP',
    priceNote: SELLING_PRICE_NOTE,
    vintedPriceGbp: input.vintedPriceGbp,
    depopPriceGbp: input.depopPriceGbp,
    size: input.size || '',
    condition: input.condition || '',
    conditionNote: input.conditionNote || '',
    category: input.category || '',
    platforms: input.platforms || [],
    botNote: input.botNote || 'Authenticity photos (outsole, insole, size label) are at the end of the photo set.',
    uploadedAtLondon: input.uploadedAtLondon || '',
    timezone: 'Europe/London',
    photoFiles: input.photoFiles || [],
    destinations: input.destinations || [],
    matchedRow: input.matchedRow || null,
    authenticity: input.authenticity || ['Outsole', 'Insole', 'Size label'],
    gender: input.gender || '',
  };
}

export function formatDetailsText(details: DetailsFile): string {
  const price = details.price || details.priceGbp;
  const platforms = (details.platforms || []).join(', ');
  const photos = (details.photoFiles || []).join('\n');
  const folders = (details.destinations || [])
    .map((dest) => `- ${dest.label || 'Folder'}: ${dest.folderUrl || dest.folderId || ''}`)
    .join('\n');
  const matched = details.matchedRow;
  const cellLines = Object.entries(matched?.cells || {})
    .map(([key, value]) => `${key}: ${value}`)
    .join('\n');
  return [
    'WW Photo Upload',
    `SKU: ${details.sku || '—'}`,
    `Title: ${details.title || '—'}`,
    `Price: £${price === '' || price == null ? '—' : price} (selling price for this folder)`,
    `Vinted price: £${details.vintedPriceGbp}`,
    `Depop price: £${details.depopPriceGbp}`,
    `Size: ${details.size || '—'}`,
    `Condition: ${details.condition || '—'}`,
    `Condition note: ${details.conditionNote || '—'}`,
    `Category: ${details.category || '—'}`,
    `Platforms: ${platforms || '—'}`,
    `Note for bot: ${details.botNote || '—'}`,
    `Uploaded: ${details.uploadedAtLondon || '—'} (UK time)`,
    '',
    'Folders:',
    folders || '—',
    '',
    'Photos:',
    photos || '—',
    '',
    'Matched spreadsheet row',
    `Sheet: ${matched?.sheet || '—'}`,
    `Row: ${matched?.rowNumber != null ? matched.rowNumber : '—'}`,
    cellLines || '—',
    '',
    `Authenticity photos at end: ${(details.authenticity || []).join(', ') || '—'}`,
    `Gender: ${details.gender || '—'}`,
  ].join('\n');
}
