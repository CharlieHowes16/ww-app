export const SELLING_PRICE_NOTE =
  "priceGbp is the Vinted selling price typed into Wearwhile. depopPriceGbp is 10% below that, rounded to the nearest pound. COST in the spreadsheet is what was paid, not the listing price.";

export const CATEGORIES = ["Trainers", "Boots", "Sandals", "Slides", "Other"] as const;
export const CONDITIONS = [
  "New with tags",
  "New without tags",
  "Very good",
  "Good",
  "Satisfactory",
] as const;
export const GENDERS = ["Men's", "Women's"] as const;
export const MAX_PHOTOS = 20;
export const POSTED_FOLDER_NAME = "Posted";

export type PhotoRole = "" | "outsole" | "insole" | "sizeLabel";

export const PHOTO_ROLES: { id: PhotoRole; label: string }[] = [
  { id: "", label: "Listing photo" },
  { id: "outsole", label: "Outsole" },
  { id: "insole", label: "Insole" },
  { id: "sizeLabel", label: "Size label" },
];

const ROLE_ORDER: PhotoRole[] = ["outsole", "insole", "sizeLabel"];

export function ukSizeOptions(min = 3, max = 13): string[] {
  const sizes: string[] = [];
  for (let step = min * 2; step <= max * 2; step += 1) {
    const n = step / 2;
    const label = n % 1 === 0 ? String(n) : n.toFixed(1);
    sizes.push(`UK ${label}`);
  }
  return sizes;
}

export function parseSize(value: unknown): string {
  const raw = String(value ?? "")
    .replace(/\u00a0/g, " ")
    .trim();
  if (!raw) return "";
  let num = "";
  const re = /uk\s*(\d{1,2}(?:\.\d+)?)(?!\d)/gi;
  let match: RegExpExecArray | null;
  while ((match = re.exec(raw))) num = match[1];
  if (!num && /^\d{1,2}(?:\.\d+)?$/.test(raw)) num = raw;
  if (!num) return "";
  const n = Number(num);
  if (!Number.isFinite(n) || n < 1 || n > 20) return "";
  const rounded = Math.round(n * 10) / 10;
  return `UK ${String(rounded)}`;
}

export function formatPriceForFolder(price: unknown): string {
  const raw = typeof price === "number" ? String(price) : String(price ?? "");
  const cleaned = raw.replace(/[£,\s]/g, "");
  if (!/^\d+(?:\.\d{1,2})?$/.test(cleaned)) {
    throw new Error("Enter a price in pounds, such as 45 or 45.50.");
  }
  const n = Number(cleaned);
  if (!Number.isFinite(n) || n <= 0 || n > 100000) {
    throw new Error("Enter a price greater than zero.");
  }
  return n.toFixed(2).replace(/\.00$/, "");
}

export function sanitizeFolderPart(value: unknown): string {
  return String(value ?? "")
    .replace(/[\\/:*?"<>|]/g, " ")
    .replace(/[\u0000-\u001f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[. ]+$/g, "");
}

export function buildFolderName(parts: {
  sku?: string;
  condition?: string;
  title?: string;
  price?: unknown;
}): string {
  const sku = sanitizeFolderPart(parts.sku);
  const condition = sanitizeFolderPart(parts.condition);
  let title = sanitizeFolderPart(parts.title);
  const price = formatPriceForFolder(parts.price);
  if (!title) throw new Error("Use a title with letters or numbers.");
  if (!condition) throw new Error("Choose a condition.");
  const suffix = `-${price}-${condition}`;
  const prefix = sku ? `${sku}-` : "";
  const room = 180 - prefix.length - suffix.length;
  if (room < 3) throw new Error("The folder name is too long.");
  if (title.length > room) title = title.slice(0, room).replace(/[\s-]+$/g, "");
  return prefix + title + suffix;
}

export function isPostedName(name: string): boolean {
  return name === POSTED_FOLDER_NAME || name.startsWith(`${POSTED_FOLDER_NAME} (`);
}

export function canonicalPlatform(name: string): string {
  const key = name.trim().toLowerCase();
  if (key === "ebay") return "eBay";
  if (key === "depop") return "Depop";
  if (key === "vinted") return "Vinted";
  return "";
}

export function normalisePlatforms(list: string[]): string[] {
  const found = new Set<string>();
  for (const name of list) {
    const canon = canonicalPlatform(name);
    if (canon) found.add(canon);
  }
  return ["eBay", "Depop", "Vinted"].filter((name) => found.has(name));
}

export type DestinationPlan = {
  key: string;
  label: string;
  folderId: string;
  platforms: string[];
};

export function planDestinations(
  platforms: string[],
  folderIds: { ebayDepop?: string; vinted?: string },
): DestinationPlan[] {
  const names = normalisePlatforms(platforms);
  const plans: DestinationPlan[] = [];
  const shared = names.filter((name) => name === "eBay" || name === "Depop");
  if (shared.length) {
    plans.push({
      key: "ebay-depop",
      label: shared.length === 2 ? "eBay & Depop" : shared[0],
      folderId: folderIds.ebayDepop || "",
      platforms: shared,
    });
  }
  if (names.includes("Vinted")) {
    plans.push({
      key: "vinted",
      label: "Vinted",
      folderId: folderIds.vinted || "",
      platforms: ["Vinted"],
    });
  }
  return plans;
}

export function photoFileName(index: number): string {
  if (!Number.isFinite(index) || index < 1 || Math.floor(index) !== index) {
    throw new Error("Photo number is invalid.");
  }
  return `${String(index).padStart(2, "0")}.jpg`;
}

export function expectedPhotoNames(count: number): string[] {
  const names: string[] = [];
  for (let i = 1; i <= count; i += 1) names.push(photoFileName(i));
  return names;
}

export function missingPhotoNames(actual: string[], expected: string[]): string[] {
  const have = new Set(actual.map((name) => name.toLowerCase()));
  return expected.filter((name) => !have.has(name.toLowerCase()));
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

export function assertSafeDestination(
  parentId: string,
  parentName: string,
  destinationIds: string[],
): string {
  if (parentName === POSTED_FOLDER_NAME) return "Refusing to put anything in the Posted folder.";
  if (!destinationIds.includes(parentId)) return "That folder is not an upload destination.";
  return "";
}

export function isJpeg(bytes: Uint8Array): boolean {
  return bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xd8;
}

export type DetailsInput = {
  sku?: string;
  title?: string;
  priceGbp?: number;
  price?: string;
  depopPriceGbp?: number | null;
  depopPrice?: string;
  size?: string;
  condition?: string;
  conditionNote?: string;
  category?: string;
  platforms?: string[];
  botNote?: string;
  uploadedAtLondon?: string;
  photoFiles?: string[];
  photoRoles?: string[];
  destinations?: Array<Record<string, unknown>>;
  matchedRow?: Record<string, unknown> | null;
  gender?: string;
};

export function buildDetails(input: DetailsInput = {}) {
  return {
    sku: input.sku || "",
    title: input.title || "",
    priceGbp: input.priceGbp,
    price: input.price || "",
    currency: "GBP",
    priceNote: SELLING_PRICE_NOTE,
    depopPriceGbp: input.depopPriceGbp ?? null,
    depopPrice: input.depopPrice || "",
    size: input.size || "",
    condition: input.condition || "",
    conditionNote: input.conditionNote || "",
    category: input.category || "",
    platforms: input.platforms || [],
    botNote: input.botNote || "",
    uploadedAtLondon: input.uploadedAtLondon || "",
    timezone: "Europe/London",
    photoFiles: input.photoFiles || [],
    photoRoles: input.photoRoles || [],
    destinations: input.destinations || [],
    matchedRow: input.matchedRow || null,
    gender: input.gender || "",
  };
}

export function formatDetailsText(details: ReturnType<typeof buildDetails>): string {
  const price = details.price || (details.priceGbp != null ? String(details.priceGbp) : "");
  const platforms = (details.platforms || []).join(", ");
  const photos = (details.photoFiles || []).join("\n");
  const folders = (details.destinations || [])
    .map((dest) => {
      const label = String(dest.label || "Folder");
      const url = String(dest.folderUrl || dest.folderId || "");
      return `- ${label}: ${url}`;
    })
    .join("\n");
  const matched = (details.matchedRow || {}) as { sheet?: string; rowNumber?: number; cells?: Record<string, string> };
  const cells = matched.cells || {};
  const cellLines = Object.keys(cells)
    .map((key) => `${key}: ${cells[key]}`)
    .join("\n");
  const depop =
    details.depopPriceGbp != null && details.depopPriceGbp > 0
      ? `Depop price: £${details.depopPrice || details.depopPriceGbp}`
      : "Depop price: —";
  return [
    "WW Photo Upload",
    `SKU: ${details.sku || "—"}`,
    `Title: ${details.title || "—"}`,
    `Price: £${price === "" ? "—" : price} (selling price)`,
    `Size: ${details.size || "—"}`,
    `Condition: ${details.condition || "—"}`,
    `Condition note: ${details.conditionNote || "—"}`,
    `Category: ${details.category || "—"}`,
    `Platforms: ${platforms || "—"}`,
    `Note for bot: ${details.botNote || "—"}`,
    `Uploaded: ${details.uploadedAtLondon || "—"} (UK time)`,
    "",
    "Folders:",
    folders || "—",
    "",
    "Photos:",
    photos || "—",
    "",
    "Matched spreadsheet row",
    `Sheet: ${matched.sheet || "—"}`,
    `Row: ${matched.rowNumber != null ? matched.rowNumber : "—"}`,
    cellLines || "—",
    "",
    depop,
    `Gender: ${details.gender || "—"}`,
  ].join("\n");
}

export type SubmissionInput = {
  title?: string;
  price?: unknown;
  size?: string;
  gender?: string;
  condition?: string;
  conditionNote?: string;
  category?: string;
  platforms?: string[];
  botNote?: string;
  photoCount?: number;
  sku?: string;
};

export function validateSubmission(
  input: SubmissionInput,
  config?: { sizes?: string[]; maxPhotos?: number },
): { error: string } | { value: Record<string, unknown> } {
  const title = String(input.title || "")
    .trim()
    .replace(/\s+/g, " ");
  if (!title) return { error: "Enter a title." };
  if (title.length > 140) return { error: "Title is too long. Keep it under 140 characters." };
  if (!sanitizeFolderPart(title)) return { error: "Use a title with letters or numbers." };

  let priceLabel: string;
  try {
    priceLabel = formatPriceForFolder(input.price);
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Enter a price." };
  }

  const sizes = config?.sizes || ukSizeOptions();
  const size = String(input.size || "").trim();
  if (!size || !sizes.includes(size)) return { error: "Choose a UK shoe size." };

  const gender = String(input.gender || "").trim();
  if (!GENDERS.includes(gender as (typeof GENDERS)[number])) return { error: "Choose Men's or Women's." };

  const condition = String(input.condition || "").trim();
  if (!CONDITIONS.includes(condition as (typeof CONDITIONS)[number])) return { error: "Choose a condition." };

  const conditionNote = String(input.conditionNote || "").trim();
  if (conditionNote.length > 2000) return { error: "Flaws note is too long." };

  const category = String(input.category || "").trim();
  if (!CATEGORIES.includes(category as (typeof CATEGORIES)[number])) return { error: "Choose a category." };

  const platforms = normalisePlatforms(input.platforms || []);
  if (!platforms.length) return { error: "Turn on at least one of Vinted, Depop, or eBay." };

  const botNote = String(input.botNote || "").trim();
  if (botNote.length > 2000) return { error: "Note for the bot is too long." };

  const photoCount = Number(input.photoCount);
  const maxPhotos = config?.maxPhotos || MAX_PHOTOS;
  if (!Number.isFinite(photoCount) || Math.floor(photoCount) !== photoCount || photoCount < 1) {
    return { error: "Add at least one photo." };
  }
  if (photoCount > maxPhotos) return { error: `Too many photos. ${maxPhotos} is the limit for one pair.` };

  const sku = String(input.sku ?? "").trim();
  if (!sku) return { error: "Choose the stock row this upload belongs to." };

  return {
    value: {
      title,
      priceGbp: Number(priceLabel),
      priceLabel,
      size,
      gender,
      condition,
      conditionNote,
      category,
      platforms,
      botNote,
      photoCount,
      sku,
    },
  };
}

export type ListingDraft = {
  hasPair: boolean;
  title: string;
  price: number | null;
  size: string;
  gender: string;
  condition: string;
  platformCount: number;
  photoCount: number;
};

/**
 * Blocks a send only when a required listing field is missing.
 * Angles and authenticity shots (outsole, insole, size label) are guidance.
 * They are not checked here, so a set with at least one photo can be sent.
 */
export function listingIssues(draft: ListingDraft): string[] {
  const problems: string[] = [];
  if (!draft.hasPair) problems.push("Choose a pair from stock.");
  if (!draft.title.trim()) problems.push("Add a title.");
  if (!draft.price) problems.push("Enter the Vinted price.");
  if (!draft.size) problems.push("Choose a UK size.");
  if (!draft.gender) problems.push("Choose men’s or women’s.");
  if (!draft.condition) problems.push("Choose a condition.");
  if (!draft.platformCount) problems.push("Turn on a platform.");
  if (draft.photoCount < 1) problems.push("Add at least one photo.");
  return problems;
}

export function titleFromItem(item: string, size: string): string {
  let title = item.trim();
  if (size && title.toLowerCase().endsWith(size.toLowerCase())) {
    title = title.slice(0, -size.length);
  }
  return title.replace(/[\s\-–]+$/g, "").replace(/\s+/g, " ").trim();
}

export function moveAuthenticityToEnd<T extends { role: PhotoRole }>(photos: T[]): T[] {
  const plain = photos.filter((photo) => !photo.role);
  const auth = photos
    .filter((photo) => photo.role)
    .sort((a, b) => ROLE_ORDER.indexOf(a.role) - ROLE_ORDER.indexOf(b.role));
  return [...plain, ...auth];
}

export function authenticityTrailing(roles: PhotoRole[]): boolean {
  const first = roles.findIndex((role) => role);
  if (first === -1) return true;
  for (let i = first; i < roles.length; i += 1) {
    if (!roles[i]) return false;
  }
  const present = roles.filter(Boolean);
  const sorted = [...present].sort((a, b) => ROLE_ORDER.indexOf(a) - ROLE_ORDER.indexOf(b));
  return present.join("|") === sorted.join("|");
}

export function missingAuthenticity(roles: PhotoRole[]): string[] {
  return ROLE_ORDER.filter((role) => !roles.includes(role)).map((role) => {
    if (role === "outsole") return "Outsole";
    if (role === "insole") return "Insole";
    return "Size label";
  });
}

export function isAvailableForUpload(status: string): boolean {
  const s = status
    .replace(/\u00a0/g, " ")
    .trim()
    .toLowerCase()
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ");
  if (!s) return false;
  if (s.includes("cancel") || s.includes("refund")) return false;
  if (s.includes("sold")) return false;
  if (
    s.includes("pending") ||
    s.includes("in transit") ||
    s.includes("awaiting delivery") ||
    s.includes("awaiting collection")
  ) {
    return false;
  }
  return (
    s.includes("not listed") ||
    s.includes("unlisted") ||
    s.includes("unlist") ||
    s.includes("to list") ||
    s.includes("available") ||
    s.includes("listed") ||
    s.includes("posted") ||
    s.includes("in stock")
  );
}
