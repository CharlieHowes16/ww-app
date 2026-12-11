import { withDeadline } from "./deadline";
import { fittedSize, isHeicName, PHOTO_EDGE_FALLBACKS, PHOTO_MAX_UPLOAD_BYTES, qualitySteps } from "./photo-prep";

export async function preparePhoto(file: File): Promise<Blob> {
  try {
    return await withDeadline(compressPhoto(file), 45_000, "Reading that photo");
  } catch (err) {
    if (err instanceof Error && /timed out/i.test(err.message)) {
      throw new Error(`Could not read ${file.name || "that photo"} in time. Export it as a JPEG and add it again.`);
    }
    throw err;
  }
}

async function compressPhoto(file: File): Promise<Blob> {
  const source = await decodePhoto(file);
  try {
    for (const edge of PHOTO_EDGE_FALLBACKS) {
      const size = fittedSize(source.width, source.height, edge);
      const canvas = document.createElement("canvas");
      canvas.width = size.width;
      canvas.height = size.height;
      const ctx = canvas.getContext("2d");
      if (!ctx) break;
      ctx.drawImage(source, 0, 0, size.width, size.height);
      for (const quality of qualitySteps()) {
        const blob = await canvasToJpeg(canvas, quality);
        if (blob.size <= PHOTO_MAX_UPLOAD_BYTES && blob.size >= 100) return blob;
      }
    }
  } finally {
    source.close();
  }
  throw new Error("That photo is still over 1 MB after compressing. Try a different shot.");
}

async function decodePhoto(file: File): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(file);
  } catch {
    if (!isHeicName(file.name, file.type)) {
      throw new Error(`Could not read ${file.name || "that photo"}. Use a JPEG, PNG, or HEIC shot.`);
    }
  }
  const converted = await decodeHeic(file);
  try {
    return await createImageBitmap(converted);
  } catch {
    throw new Error(`Could not read ${file.name || "that HEIC photo"}. Export it as a JPEG and add it again.`);
  }
}

async function decodeHeic(file: File): Promise<Blob> {
  try {
    const heic2any = (await import("heic2any")).default;
    const result = await heic2any({ blob: file, toType: "image/jpeg", quality: 0.9 });
    const blob = Array.isArray(result) ? result[0] : result;
    if (!blob) throw new Error("empty");
    return blob;
  } catch {
    throw new Error(`Could not read ${file.name || "that HEIC photo"}. Export it as a JPEG and add it again.`);
  }
}

function canvasToJpeg(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Could not compress that photo."))),
      "image/jpeg",
      quality,
    );
  });
}
