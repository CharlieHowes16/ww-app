import { randomFillSync } from "crypto";
import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { POST as photoRoute } from "@/app/api/upload/photo/route";
import { addUploadPhoto, finishUpload, startUpload } from "@/lib/google";
import { fittedSize, PHOTO_EDGE_FALLBACKS, PHOTO_MAX_UPLOAD_BYTES, qualitySteps } from "@/lib/photo-prep";
import { sendPreparedPhoto } from "@/lib/send-photo";
import { isJpeg } from "@/lib/upload";

async function largeJpeg(seed: number): Promise<Buffer> {
  const width = 4032;
  const height = 3024;
  const pixels = Buffer.allocUnsafe(width * height * 3);
  randomFillSync(pixels);
  pixels[0] = seed;
  return sharp(pixels, { raw: { width, height, channels: 3 } }).jpeg({ quality: 95 }).toBuffer();
}

async function compressLikeTheBrowser(input: Buffer): Promise<Buffer> {
  const meta = await sharp(input).metadata();
  const width = meta.width || 1;
  const height = meta.height || 1;
  for (const edge of PHOTO_EDGE_FALLBACKS) {
    const size = fittedSize(width, height, edge);
    for (const quality of qualitySteps()) {
      const out = await sharp(input)
        .resize(size.width, size.height, { fit: "inside", withoutEnlargement: true })
        .jpeg({ quality: Math.round(quality * 100) })
        .toBuffer();
      if (out.length <= PHOTO_MAX_UPLOAD_BYTES && out.length >= 100) return out;
    }
  }
  throw new Error("fixture did not compress");
}

describe("photo upload size", () => {
  it("rejects a 6 MB body with a size error, not a rate-limit message", async () => {
    const big = new Uint8Array(6_000_000);
    big[0] = 0xff;
    big[1] = 0xd8;
    const res = await photoRoute(
      new Request("http://localhost/api/upload/photo", {
        method: "POST",
        headers: {
          "content-type": "image/jpeg",
          "content-length": String(big.length),
          "x-upload-token": "demo",
          "x-photo-index": "1",
        },
        body: big,
      }),
    );
    expect(res.status).toBe(413);
    const body = (await res.json()) as { error?: string };
    expect(body.error).toMatch(/1 MB/);
    expect(body.error).not.toMatch(/rate limiting/);
  });

  it("compresses 8 photos over 5 MB and sends them one at a time", async () => {
    const started = await startUpload({
      sku: "0099",
      title: "Sample Court",
      priceLabel: "40",
      condition: "Good",
      platforms: ["Vinted", "Depop"],
      photoCount: 8,
      details: { sku: "0099", title: "Sample Court", priceGbp: 40, platforms: ["Vinted", "Depop"] },
    });
    expect(started.demo).toBe(true);
    const names: string[] = [];
    const before: number[] = [];
    const after: number[] = [];
    for (let index = 1; index <= 8; index += 1) {
      const original = await largeJpeg(index);
      expect(original.length).toBeGreaterThan(5_000_000);
      const compressed = await compressLikeTheBrowser(original);
      expect(compressed.length).toBeLessThanOrEqual(PHOTO_MAX_UPLOAD_BYTES);
      expect(isJpeg(compressed)).toBe(true);
      const meta = await sharp(compressed).metadata();
      expect(Math.max(meta.width || 0, meta.height || 0)).toBeLessThanOrEqual(2000);
      const sent = await photoRoute(
        new Request("http://localhost/api/upload/photo", {
          method: "POST",
          headers: {
            "content-type": "image/jpeg",
            "content-length": String(compressed.length),
            "x-upload-token": started.token,
            "x-photo-index": String(index),
          },
          body: new Uint8Array(compressed),
        }),
      );
      expect(sent.status).toBe(200);
      const body = (await sent.json()) as { name?: string };
      names.push(body.name || "");
      before.push(original.length);
      after.push(compressed.length);
      const direct = await addUploadPhoto(started.token, index, compressed);
      expect(direct.name).toBe(`${String(index).padStart(2, "0")}.jpg`);
    }
    expect(names).toEqual(["01.jpg", "02.jpg", "03.jpg", "04.jpg", "05.jpg", "06.jpg", "07.jpg", "08.jpg"]);
    const finished = await finishUpload(started.token);
    expect(finished.demo).toBe(true);
    expect(Math.min(...before)).toBeGreaterThan(5_000_000);
    expect(Math.max(...after)).toBeLessThanOrEqual(PHOTO_MAX_UPLOAD_BYTES);
  }, 120_000);
});

describe("direct Drive upload", () => {
  it("puts the bytes on the session URL and falls back to one server request", async () => {
    const blob = new Blob([Uint8Array.from([0xff, 0xd8, 0xff, 0xd9, ...new Uint8Array(200)])], { type: "image/jpeg" });
    const calls: { url: string; method: string; bytes: number }[] = [];
    const fetchImpl: typeof fetch = async (input, init) => {
      const url = String(input);
      const body = init?.body;
      const bytes = body instanceof Blob ? body.size : 0;
      calls.push({ url, method: init?.method || "GET", bytes });
      if (url.endsWith("/api/upload/session")) {
        return Response.json({
          token: "live-token",
          sessions: [{ folderId: "folder-1", label: "Vinted", name: "01.jpg", url: "https://upload.example/session", fileId: "", done: false }],
        });
      }
      if (url === "https://upload.example/session") {
        return Response.json({ id: "file-1" });
      }
      if (url.endsWith("/api/upload/commit")) {
        return Response.json({ token: "live-token-2" });
      }
      return Response.json({ error: "unexpected" }, { status: 500 });
    };
    const sent = await sendPreparedPhoto({ token: "live-token", index: 1, blob, fetchImpl });
    expect(sent).toEqual({ token: "live-token-2", via: "drive" });
    expect(calls.map((call) => call.url)).toEqual([
      "/api/upload/session",
      "https://upload.example/session",
      "/api/upload/commit",
    ]);
    expect(calls[1]?.bytes).toBe(blob.size);
    expect(calls.some((call) => call.url.endsWith("/api/upload/photo"))).toBe(false);

    const fallbackCalls: string[] = [];
    const fallbackFetch: typeof fetch = async (input, init) => {
      const url = String(input);
      fallbackCalls.push(url);
      if (url.endsWith("/api/upload/session")) {
        return Response.json({
          token: "live-token",
          sessions: [{ folderId: "folder-1", label: "Vinted", name: "01.jpg", url: "https://upload.example/session", fileId: "", done: false }],
        });
      }
      if (url === "https://upload.example/session") throw new Error("Failed to fetch");
      if (url.endsWith("/api/upload/photo")) {
        expect(init?.headers && (init.headers as Record<string, string>)["Content-Type"]).toBe("image/jpeg");
        expect(init?.body).toBe(blob);
        return Response.json({ token: "server-token" });
      }
      return Response.json({ error: "unexpected" }, { status: 500 });
    };
    const fallback = await sendPreparedPhoto({ token: "live-token", index: 1, blob, fetchImpl: fallbackFetch });
    expect(fallback).toEqual({ token: "server-token", via: "server" });
    expect(fallbackCalls).toContain("/api/upload/photo");
  });

  it("falls back when the Drive PUT never finishes", async () => {
    const blob = new Blob([Uint8Array.from([0xff, 0xd8, 0xff, 0xd9, ...new Uint8Array(200)])], { type: "image/jpeg" });
    const calls: string[] = [];
    const fetchImpl: typeof fetch = (input, init) => {
      const url = String(input);
      calls.push(url);
      if (url.endsWith("/api/upload/session")) {
        return Promise.resolve(Response.json({
          token: "live-token",
          sessions: [{ folderId: "folder-1", label: "Vinted", name: "01.jpg", url: "https://upload.example/session", fileId: "", done: false }],
        }));
      }
      if (url === "https://upload.example/session") {
        return new Promise((_resolve, reject) => {
          const fail = () => reject(new Error("aborted"));
          if (init?.signal?.aborted) fail();
          init?.signal?.addEventListener("abort", fail, { once: true });
        });
      }
      if (url.endsWith("/api/upload/photo")) return Promise.resolve(Response.json({ token: "server-token" }));
      return Promise.resolve(Response.json({ error: "unexpected" }, { status: 500 }));
    };
    const sent = await sendPreparedPhoto({
      token: "live-token",
      index: 1,
      blob,
      fetchImpl,
      deadlines: { put: 40, session: 1000, photo: 1000 },
    });
    expect(sent).toEqual({ token: "server-token", via: "server" });
    expect(calls.filter((url) => url === "https://upload.example/session")).toHaveLength(1);
    expect(calls).toContain("/api/upload/photo");
  });
});
