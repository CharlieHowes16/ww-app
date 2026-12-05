/** Longest side after a phone photo is prepared for Drive. */
export const PHOTO_LONG_EDGE = 2000;

/** Hard ceiling for one photo. Vercel rejects request bodies near 4.5 MB, so stay far under that. */
export const PHOTO_MAX_UPLOAD_BYTES = 1_000_000;

export const PHOTO_QUALITY_START = 0.82;
export const PHOTO_QUALITY_FLOOR = 0.5;
export const PHOTO_QUALITY_STEP = 0.08;

/** If the floor quality is still too big, try a shorter long edge. */
export const PHOTO_EDGE_FALLBACKS = [2000, 1600, 1200] as const;

export function fittedSize(width: number, height: number, longEdge = PHOTO_LONG_EDGE): { width: number; height: number } {
  const edge = Math.max(width, height, 1);
  const scale = edge > longEdge ? longEdge / edge : 1;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/** Qualities to try at one size, highest first, stopping at the floor. */
export function qualitySteps(start = PHOTO_QUALITY_START, floor = PHOTO_QUALITY_FLOOR, step = PHOTO_QUALITY_STEP): number[] {
  const steps: number[] = [];
  let quality = start;
  while (quality >= floor - 1e-9) {
    steps.push(Math.round(quality * 100) / 100);
    quality -= step;
  }
  return steps.length ? steps : [floor];
}

export function isHeicName(name: string, type = ""): boolean {
  const mime = type.toLowerCase();
  if (mime === "image/heic" || mime === "image/heif" || mime === "image/heic-sequence") return true;
  return /\.(heic|heif)$/i.test(name);
}

export function photoTooBigMessage(): string {
  return "That photo is still over 1 MB after compressing. Add it again. Your other photos are still selected.";
}
