import { describe, expect, it } from "vitest";
import { withDeadline } from "@/lib/deadline";
import { fetchDeadline } from "@/lib/fetch-deadline";
import { friendlyGoogleError } from "@/lib/errors";
import { folderCollisionQuery, resetGoogleCaches, startUpload } from "@/lib/google";
import { acceptedOrigin } from "@/lib/upload-origin";
import { GET as versionRoute } from "@/app/api/version/route";
import { GET as serviceWorkerRoute } from "@/app/sw.js/route";
import { runUpload, UploadFailed, type UploadListing, type UploadPhoto } from "@/lib/uploader";

const listing: UploadListing = {
  sku: "1018",
  title: "Cinder Low - White",
  price: "40",
  size: "UK 9",
  gender: "Men's",
  condition: "Good",
  conditionNote: "",
  category: "Trainers",
  platforms: ["Vinted", "Depop"],
  botNote: "",
  rowNumber: 12,
  item: "Cinder Low - White - UK 9",
};

function photo(id: string, role = ""): UploadPhoto {
  const bytes = new Uint8Array(180);
  bytes[0] = 0xff;
  bytes[1] = 0xd8;
  bytes[2] = id.charCodeAt(0);
  return { id, role, blob: new Blob([bytes], { type: "image/jpeg" }) };
}

describe("upload network deadlines", () => {
  it("rejects a request that never finishes and names the step", async () => {
    const fetchImpl: typeof fetch = (_input, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(new Error("aborted")), { once: true });
      });
    await expect(
      fetchDeadline("https://example.test/start", { method: "POST", body: "{}" }, {
        timeoutMs: 30,
        retries: 0,
        label: "Opening the Drive folders",
        fetchImpl,
      }),
    ).rejects.toThrow(/Opening the Drive folders timed out/);
  });

  it("retries a 504 once and then returns the next success", async () => {
    let calls = 0;
    const fetchImpl: typeof fetch = async () => {
      calls += 1;
      if (calls === 1) return new Response("timeout", { status: 504 });
      return Response.json({ ok: true });
    };
    const res = await fetchDeadline("https://example.test/start", { method: "POST", body: "{}" }, {
      timeoutMs: 1000,
      retries: 1,
      label: "Opening the Drive folders",
      fetchImpl,
      sleep: async () => undefined,
    });
    expect(res.status).toBe(200);
    expect(calls).toBe(2);
  });

  it("does not retry a rejected form", async () => {
    let calls = 0;
    const fetchImpl: typeof fetch = async () => {
      calls += 1;
      return Response.json({ error: "Choose a condition." }, { status: 400 });
    };
    const res = await fetchDeadline("https://example.test/start", { method: "POST", body: "{}" }, {
      timeoutMs: 1000,
      retries: 1,
      label: "Opening the Drive folders",
      fetchImpl,
      sleep: async () => undefined,
    });
    expect(res.status).toBe(400);
    expect(calls).toBe(1);
  });

  it("describes a Google timeout without calling it a rate limit", () => {
    const message = friendlyGoogleError(new Error("Google Drive timed out after 25 seconds."), "upload");
    expect(message).toMatch(/timed out/i);
    expect(message).not.toMatch(/rate limiting/);
  });

  it("gives up when work never settles", async () => {
    await expect(withDeadline(new Promise(() => undefined), 20, "Google Drive")).rejects.toThrow(/Google Drive timed out/);
  });
});

describe("upload folder query and origin", () => {
  it("looks up only names that could collide, with quotes escaped", () => {
    const query = folderCollisionQuery("parent", "A's");
    expect(query).toContain("'parent' in parents");
    expect(query).toContain("trashed = false");
    expect(query).toContain("name contains 'A\\'s'");
    expect(query).not.toContain("mimeType");
  });

  it("binds a Drive session only to this site's origin", () => {
    expect(acceptedOrigin({
      originHeader: "https://ww-app-seven.vercel.app",
      hostHeader: "ww-app-seven.vercel.app",
    })).toBe("https://ww-app-seven.vercel.app");
    expect(acceptedOrigin({
      originHeader: "https://evil.example",
      hostHeader: "ww-app-seven.vercel.app",
    })).toBe("");
    expect(acceptedOrigin({
      originHeader: null,
      hostHeader: "localhost:3000",
      claimed: "http://localhost:3000",
    })).toBe("http://localhost:3000");
  });

  it("reuses a finished start when the phone retries the same send", async () => {
    resetGoogleCaches();
    const input = {
      sku: "1018",
      title: "Cinder Low",
      priceLabel: "40",
      condition: "Good",
      platforms: ["Vinted"],
      photoCount: 1,
      details: { sku: "1018", title: "Cinder Low" },
      clientId: "retry-client-1",
    };
    const [first, second] = await Promise.all([startUpload(input), startUpload(input)]);
    expect(first.demo).toBe(true);
    expect(second.token).toBe(first.token);
    expect(second.folders[0]?.name).toBe(first.folders[0]?.name);
  });
});

describe("app version", () => {
  it("publishes a build id the phone can compare", async () => {
    const res = versionRoute();
    expect(res.headers.get("cache-control")).toMatch(/no-store/);
    const body = (await res.json()) as { build: string };
    expect(body.build.length).toBeGreaterThan(0);
  });

  it("serves a worker that does not intercept fetches", async () => {
    const res = serviceWorkerRoute();
    const text = await res.text();
    expect(res.headers.get("content-type")).toMatch(/javascript/);
    expect(text).not.toContain('addEventListener("fetch"');
    expect(text).toContain("caches.delete");
    expect(text).toContain("skipWaiting");
  });
});

describe("upload run", () => {
  it("sends six photos in the given order and counts them one at a time", async () => {
    const roles = ["", "", "", "", "", "sizeLabel"];
    const photos = roles.map((role, index) => photo(`p${index}`, role));
    const indices: number[] = [];
    const messages: string[] = [];
    let rolesSent: string[] = [];
    const fetchImpl: typeof fetch = async (input, init) => {
      const url = String(input);
      const headers = (init?.headers || {}) as Record<string, string>;
      if (url.endsWith("/api/upload/start")) {
        rolesSent = (JSON.parse(String(init?.body)) as { photoRoles: string[] }).photoRoles;
        return Response.json({
          token: "demo",
          demo: true,
          folders: [{ label: "Vinted", name: "1018-Cinder Low - White-40-Good", url: "https://drive.google.com/drive/folders/abc" }],
        });
      }
      if (url.endsWith("/api/upload/photo")) {
        indices.push(Number(headers["X-Photo-Index"]));
        return Response.json({ token: "demo" });
      }
      if (url.endsWith("/api/upload/finish")) {
        return Response.json({
          demo: true,
          folders: [
            { label: "Vinted", name: "1018-Cinder Low - White-40-Good", url: "https://drive.google.com/drive/folders/abc" },
            { label: "Depop", name: "1018-Cinder Low - White-40-Good", url: "https://drive.google.com/drive/folders/def" },
          ],
        });
      }
      return Response.json({ error: "unexpected" }, { status: 500 });
    };
    const result = await runUpload({
      listing,
      photos,
      fetchImpl,
      onProgress: (progress) => messages.push(progress.message),
    });
    expect(rolesSent).toEqual(roles);
    expect(indices).toEqual([1, 2, 3, 4, 5, 6]);
    expect(messages).toContain("3 of 6 uploaded");
    expect(messages).toContain("6 of 6 uploaded");
    expect(result.uploaded).toBe(6);
    expect(result.folders.map((folder) => folder.url)).toEqual([
      "https://drive.google.com/drive/folders/abc",
      "https://drive.google.com/drive/folders/def",
    ]);
  });

  it("surfaces a hung folder request instead of leaving the send unfinished", async () => {
    const messages: string[] = [];
    const fetchImpl: typeof fetch = (_input, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(new Error("aborted")), { once: true });
      });
    const error = await runUpload({
      listing,
      photos: [photo("only")],
      fetchImpl,
      retries: 0,
      deadlines: { start: 40 },
      onProgress: (progress) => messages.push(progress.message),
    }).catch((err: unknown) => err);
    expect(error).toBeInstanceOf(UploadFailed);
    expect((error as UploadFailed).message).toMatch(/Opening the Drive folders timed out/);
    expect((error as UploadFailed).resume.token).toBe("");
    expect((error as UploadFailed).resume.clientId.length).toBeGreaterThan(8);
    expect(messages.some((message) => message.startsWith("Opening the Drive folders"))).toBe(true);
  });

  it("continues the remaining photos after a failure", async () => {
    let failPhoto = true;
    const fetchImpl: typeof fetch = async (input, init) => {
      const url = String(input);
      const headers = (init?.headers || {}) as Record<string, string>;
      if (url.endsWith("/api/upload/start")) return Response.json({ token: "demo", folders: [] });
      if (url.endsWith("/api/upload/photo")) {
        const index = Number(headers["X-Photo-Index"]);
        if (index === 2 && failPhoto) return Response.json({ error: "Drive rejected that photo. Your photos are still selected." }, { status: 500 });
        return Response.json({ token: "demo" });
      }
      if (url.endsWith("/api/upload/finish")) return Response.json({ demo: true, folders: [{ label: "Vinted", name: "pair", url: "https://drive.google.com/x" }] });
      return Response.json({ error: "unexpected" }, { status: 500 });
    };
    const photos = [photo("a"), photo("b"), photo("c")];
    const failed = await runUpload({ listing, photos, fetchImpl, retries: 0 }).catch((err: unknown) => err);
    expect(failed).toBeInstanceOf(UploadFailed);
    expect((failed as UploadFailed).resume.nextIndex).toBe(1);
    expect((failed as UploadFailed).photoId).toBe("b");
    failPhoto = false;
    const indices: number[] = [];
    const continued = await runUpload({
      listing,
      photos,
      resume: (failed as UploadFailed).resume,
      fetchImpl: async (input, init) => {
        const url = String(input);
        const headers = (init?.headers || {}) as Record<string, string>;
        if (url.endsWith("/api/upload/start")) throw new Error("start should not run again");
        if (url.endsWith("/api/upload/photo")) indices.push(Number(headers["X-Photo-Index"]));
        return fetchImpl(input, init);
      },
    });
    expect(indices).toEqual([2, 3]);
    expect(continued.uploaded).toBe(3);
    expect(continued.folders[0]?.url).toBe("https://drive.google.com/x");
  });
});
