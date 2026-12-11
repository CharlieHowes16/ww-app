import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const batchGet = vi.hoisted(() => vi.fn());
const metaGet = vi.hoisted(() => vi.fn());
const valuesGet = vi.hoisted(() => vi.fn());
const valuesClear = vi.hoisted(() => vi.fn());
const valuesUpdate = vi.hoisted(() => vi.fn());
const batchUpdate = vi.hoisted(() => vi.fn());
const filesGet = vi.hoisted(() => vi.fn());
const filesList = vi.hoisted(() => vi.fn());
const filesCreate = vi.hoisted(() => vi.fn());
const filesUpdate = vi.hoisted(() => vi.fn());
const authorize = vi.hoisted(() => vi.fn(async () => ({ access_token: "token" })));
const constructed = vi.hoisted(() => ({ auth: 0, sheets: 0, drive: 0 }));

vi.mock("googleapis", () => {
  class JWT {
    authorize = authorize;
    constructor() {
      constructed.auth += 1;
    }
  }
  const sheetsApi = {
    spreadsheets: {
      get: metaGet,
      batchUpdate,
      values: { batchGet, get: valuesGet, clear: valuesClear, update: valuesUpdate },
    },
  };
  const driveApi = { files: { get: filesGet, list: filesList, create: filesCreate, update: filesUpdate } };
  return {
    google: {
      auth: { JWT },
      sheets: vi.fn(() => {
        constructed.sheets += 1;
        return sheetsApi;
      }),
      drive: vi.fn(() => {
        constructed.drive += 1;
        return driveApi;
      }),
    },
  };
});

import { drivePace, retryPolicy } from "@/lib/google-quota";
import { addUploadPhoto, finishUpload, loadBooks, loadNotes, resetGoogleCaches, saveNotes, startUpload } from "@/lib/google";
import { buildFolderName } from "@/lib/upload";

const savedPace = { minGapMs: drivePace.minGapMs, maxConcurrent: drivePace.maxConcurrent };
const savedRetry = { baseMs: retryPolicy.baseMs, capMs: retryPolicy.capMs, maxAttempts: retryPolicy.maxAttempts };

function rateLimit(status = 403, reason = "userRateLimitExceeded") {
  const message = reason === "rateLimitExceeded" ? "Rate Limit Exceeded" : "User rate limit exceeded.";
  return Object.assign(new Error(message), {
    code: status,
    response: {
      status,
      data: { error: { code: status, message, errors: [{ reason, message }] } },
    },
  });
}

function jpeg(size = 120): Uint8Array {
  const bytes = new Uint8Array(size);
  bytes[0] = 0xff;
  bytes[1] = 0xd8;
  return bytes;
}

beforeEach(() => {
  resetGoogleCaches();
  constructed.auth = 0;
  constructed.sheets = 0;
  constructed.drive = 0;
  batchGet.mockReset();
  metaGet.mockReset();
  valuesGet.mockReset();
  valuesClear.mockReset();
  valuesUpdate.mockReset();
  batchUpdate.mockReset();
  filesGet.mockReset();
  filesList.mockReset();
  filesCreate.mockReset();
  filesUpdate.mockReset();
  authorize.mockClear();
  drivePace.minGapMs = 0;
  drivePace.maxConcurrent = 4;
  retryPolicy.baseMs = 5;
  retryPolicy.capMs = 20;
  retryPolicy.maxAttempts = 4;
  process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL = "wearwhile@example.iam.gserviceaccount.com";
  process.env.GOOGLE_PRIVATE_KEY = "-----BEGIN PRIVATE KEY-----\ntest\n-----END PRIVATE KEY-----\n";
  process.env.WW_SPREADSHEET_ID = "sheet-123";
  process.env.WW_VINTED_FOLDER_ID = "vinted-folder";
  process.env.WW_EBAY_DEPOP_FOLDER_ID = "ebay-folder";
  process.env.WW_SESSION_SECRET = "test-secret";
  batchGet.mockResolvedValue({ data: { valueRanges: [] } });
  metaGet.mockResolvedValue({ data: { sheets: [{ properties: { title: "Notes" } }] } });
  valuesGet.mockResolvedValue({
    data: { values: [["ID", "CREATED AT", "UPDATED AT", "CATEGORY", "PINNED", "DONE", "BODY"]] },
  });
  valuesClear.mockResolvedValue({ data: {} });
  valuesUpdate.mockResolvedValue({ data: {} });
  filesGet.mockImplementation(async ({ fileId }: { fileId: string }) => ({ data: { id: fileId, name: "To post" } }));
  filesList.mockResolvedValue({ data: { files: [] } });
  let n = 0;
  filesCreate.mockImplementation(async () => {
    n += 1;
    return { data: { id: `file-${n}`, webViewLink: `https://drive.example/${n}` } };
  });
  filesUpdate.mockResolvedValue({ data: {} });
});

afterEach(() => {
  drivePace.minGapMs = savedPace.minGapMs;
  drivePace.maxConcurrent = savedPace.maxConcurrent;
  retryPolicy.baseMs = savedRetry.baseMs;
  retryPolicy.capMs = savedRetry.capMs;
  retryPolicy.maxAttempts = savedRetry.maxAttempts;
  vi.useRealTimers();
});

describe("Sheets reads", () => {
  it("reuses one auth client, caches the books, and collapses concurrent loads", async () => {
    const [first, second] = await Promise.all([loadBooks(false), loadBooks(false)]);
    expect(first.syncedAt).toBe(second.syncedAt);
    expect(first.payload).toBe(second.payload);
    expect(batchGet).toHaveBeenCalledTimes(2);
    expect(constructed.auth).toBe(1);
    expect(constructed.sheets).toBe(1);
    expect(authorize).toHaveBeenCalledTimes(1);

    await loadBooks(false);
    expect(batchGet).toHaveBeenCalledTimes(2);

    await loadBooks(true);
    expect(batchGet).toHaveBeenCalledTimes(4);
    expect(constructed.auth).toBe(1);
  });

  it("reads the sheet again only after the books cache expires", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-03T00:00:00.000Z"));
    await loadBooks(false);
    expect(batchGet).toHaveBeenCalledTimes(2);
    vi.setSystemTime(new Date("2026-12-03T00:01:01.000Z"));
    await loadBooks(false);
    expect(batchGet).toHaveBeenCalledTimes(4);
  });

  it("retries a Sheets rate limit instead of failing the first read", async () => {
    batchGet.mockRejectedValueOnce(rateLimit(429, "rateLimitExceeded")).mockResolvedValue({ data: { valueRanges: [] } });
    const result = await loadBooks(true);
    expect(result.source).toBe("live");
    expect(batchGet.mock.calls.length).toBeGreaterThanOrEqual(3);
  });

  it("does not retry a missing spreadsheet", async () => {
    batchGet.mockRejectedValue(Object.assign(new Error("Requested entity was not found."), { code: 404, response: { status: 404 } }));
    await expect(loadBooks(true)).rejects.toThrow(/could not find/i);
    expect(batchGet).toHaveBeenCalledTimes(2);
  });

  it("caches notes and skips the spreadsheet metadata read on the next load", async () => {
    const first = await loadNotes();
    const second = await loadNotes();
    expect(first.notes).toEqual([]);
    expect(second).toEqual(first);
    expect(metaGet).toHaveBeenCalledTimes(1);
    expect(valuesGet).toHaveBeenCalledTimes(1);

    await saveNotes([]);
    expect(valuesClear).toHaveBeenCalledTimes(1);
    expect(valuesUpdate).toHaveBeenCalledTimes(1);
    await loadNotes();
    expect(valuesGet).toHaveBeenCalledTimes(1);
    expect(metaGet).toHaveBeenCalledTimes(1);
  });
});

describe("Drive uploads", () => {
  const base = {
    sku: "1018",
    title: "Court shoe",
    priceLabel: "45",
    condition: "Good",
    platforms: ["Vinted", "Depop"],
    photoCount: 2,
    details: { sku: "1018", title: "Court shoe" },
  };

  it("looks up only the new folder name, once per destination", async () => {
    await startUpload(base);
    expect(filesGet).toHaveBeenCalledTimes(2);
    expect(filesList).toHaveBeenCalledTimes(2);
    const creates = filesCreate.mock.calls.length;
    expect(creates).toBe(4);

    const firstQuery = String(filesList.mock.calls[0]?.[0].q);
    expect(firstQuery).toContain("name contains");
    expect(firstQuery).toContain("Court shoe");
    await startUpload({ ...base, sku: "1019", title: "Other court", details: { sku: "1019", title: "Other court" } });
    expect(filesGet).toHaveBeenCalledTimes(2);
    expect(filesList).toHaveBeenCalledTimes(4);
    expect(String(filesList.mock.calls[2]?.[0].q)).toContain("Other court");
    expect(filesCreate).toHaveBeenCalledTimes(creates + 4);
    expect(constructed.auth).toBe(1);
    expect(constructed.drive).toBe(1);
  });

  it("uploads a photo without a folder listing, and a retry updates the same file", async () => {
    const started = await startUpload({ ...base, platforms: ["Vinted"], photoCount: 2 });
    filesList.mockClear();
    filesCreate.mockClear();

    await addUploadPhoto(started.token, 1, jpeg());
    expect(filesList).not.toHaveBeenCalled();
    expect(filesCreate).toHaveBeenCalledTimes(1);
    expect(filesCreate.mock.calls[0][0].requestBody.name).toBe("01.jpg");

    filesCreate.mockClear();
    await addUploadPhoto(started.token, 1, jpeg());
    expect(filesCreate).not.toHaveBeenCalled();
    expect(filesUpdate).toHaveBeenCalledTimes(1);
    expect(filesList).not.toHaveBeenCalled();

    await addUploadPhoto(started.token, 2, jpeg());
    filesList.mockClear();
    filesCreate.mockClear();
    filesUpdate.mockClear();
    const finished = await finishUpload(started.token);
    expect(finished.demo).toBe(false);
    expect(filesList).not.toHaveBeenCalled();
    expect(filesCreate.mock.calls.map((call) => call[0].requestBody.name).sort()).toEqual(["details.json", "details.txt"]);
    expect(filesUpdate).toHaveBeenCalledTimes(1);
  });

  it("retries a Drive rate limit and does not create a second folder name after a failed send", async () => {
    filesCreate.mockRejectedValueOnce(rateLimit(429, "quotaExceeded"));
    const started = await startUpload({ ...base, platforms: ["Vinted"], photoCount: 1 });
    expect(started.demo).toBe(false);
    expect(filesCreate.mock.calls.length).toBeGreaterThan(2);

    resetGoogleCaches();
    authorize.mockClear();
    filesCreate.mockReset();
    filesCreate.mockImplementationOnce(async () => ({ data: { id: "folder-a", webViewLink: "https://drive.example/a" } }));
    filesCreate.mockImplementationOnce(async () => {
      throw Object.assign(new Error("backend error"), { code: 500, response: { status: 500 } });
    });
    filesCreate.mockImplementation(async ({ requestBody }: { requestBody: { name: string } }) => ({
      data: { id: `id-${requestBody.name}`, webViewLink: "https://drive.example/next" },
    }));
    await expect(startUpload({ ...base, platforms: ["Vinted"], photoCount: 1 })).rejects.toThrow(/backend error/);
    expect(filesUpdate).toHaveBeenCalled();

    filesCreate.mockClear();
    await startUpload({ ...base, platforms: ["Vinted"], photoCount: 1 });
    const folderNames = filesCreate.mock.calls
      .map((call) => String(call[0].requestBody.name))
      .filter((name) => name !== "_uploading.txt");
    expect(folderNames[0]).toBe(buildFolderName({ sku: "1018", title: "Court shoe", price: "45", condition: "Good" }));
  });

  it("spaces Drive calls when pacing is on", async () => {
    drivePace.minGapMs = 30;
    drivePace.maxConcurrent = 1;
    const started = Date.now();
    await startUpload({ ...base, platforms: ["Vinted"], photoCount: 1 });
    expect(Date.now() - started).toBeGreaterThanOrEqual(60);
    expect(filesCreate.mock.calls.length).toBeGreaterThanOrEqual(2);
  });
});
