import { test, expect } from "@playwright/test";
import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const JPEG = Buffer.from(
  "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////2wBDAf//////////////////////////////////////////////////////////////////////////////////////wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAb/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIQAxAAAAGf/9k=",
  "base64",
);

function jpegFiles(count: number): string[] {
  return Array.from({ length: count }, (_, index) => {
    const path = join(tmpdir(), `ww-shot-${index}.jpg`);
    writeFileSync(path, JPEG);
    return path;
  });
}

test.beforeEach(async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Preview with sample pairs" }).click();
  await page.waitForURL("/");
  await page.goto("/upload");
  await expect(page.getByRole("main").getByTestId("app-build")).toContainText(/Build \S+/);
});

async function fillPair(page: import("@playwright/test").Page) {
  await page.getByRole("button", { name: "Pair" }).click();
  await page.getByPlaceholder("Search SKU or name").fill("1018");
  await page.getByRole("button", { name: /Cinder Low - White/ }).click();
  await page.getByLabel("Vinted price").fill("40");
  await page.getByRole("button", { name: "Good", exact: true }).click();
}

test("home shows all-time profit and no Buy Check card", async ({ page }) => {
  await page.goto("/");
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { name: "All-time profit" })).toBeVisible();
  await expect(main.getByRole("heading", { name: "Estimated profit" })).toHaveCount(0);
  await expect(main.getByText("Buy Check")).toHaveCount(0);
  await expect(main.getByText(/minus every expense, including startup/)).toBeVisible();
  const profit = main.locator("section").filter({ has: page.getByRole("heading", { name: "All-time profit" }) });
  await expect(profit.locator(".num").first()).toHaveText(/^-?£[\d,]+(\.\d{2})?$/);
  await page.getByRole("button", { name: "More" }).click();
  await expect(page.getByRole("link", { name: /Buy Check/ })).toBeVisible();
});

test("sends six photos in order on mobile WebKit and shows the Drive result", async ({ page }) => {
  await fillPair(page);
  await page.locator("input[type=file]").setInputFiles(jpegFiles(6));
  await expect(page.getByText("06.jpg")).toBeVisible();
  await page.getByRole("button", { name: "Move later" }).first().click();
  await expect(page.getByText("06.jpg")).toBeVisible();
  await page.getByRole("button", { name: "Send photos" }).click();
  await expect(page.getByTestId("upload-status")).toContainText(/of 6/);
  const success = page.getByTestId("upload-success");
  await expect(success).toBeVisible();
  await expect(success.getByRole("heading")).toHaveText("6 of 6 uploaded");
  await expect(success).toContainText("1018-Cinder Low - White-40-Good");
  await expect(success).toContainText("Sample");
});

test("a hung folder request shows an error instead of sitting on the send", async ({ page }) => {
  await page.route("**/api/upload/start", () => new Promise(() => undefined));
  await fillPair(page);
  await page.locator("input[type=file]").setInputFiles(jpegFiles(1));
  await expect(page.getByText("01.jpg")).toBeVisible();
  await page.clock.install();
  await page.getByRole("button", { name: "Send photos" }).click();
  await expect(page.getByTestId("upload-status")).toContainText("Opening the Drive folders");
  await page.clock.runFor(55_000);
  const alert = page.locator("ul[role=alert]");
  if ((await alert.count()) === 0) await page.clock.runFor(55_000);
  await expect(alert).toContainText(/timed out/i);
  await expect(page.getByRole("button", { name: "Try again" })).toBeEnabled();
  await expect(page.getByTestId("upload-status")).toHaveCount(0);
});

test("a hung Drive upload falls back and still finishes", async ({ page }) => {
  await page.route("**/api/upload/start", (route) =>
    route.fulfill({
      json: {
        ok: true,
        token: "live-token",
        demo: false,
        folders: [{ label: "Vinted", name: "1018-Cinder Low - White-40-Good", url: "https://drive.google.com/drive/folders/test-folder" }],
      },
    }),
  );
  await page.route("**/api/upload/session", (route) =>
    route.fulfill({
      json: {
        ok: true,
        token: "live-token",
        sessions: [{ folderId: "folder-1", label: "Vinted", name: "01.jpg", url: "https://upload.example/session", fileId: "", done: false }],
      },
    }),
  );
  await page.route("https://upload.example/**", () => new Promise(() => undefined));
  await page.route("**/api/upload/photo", (route) => route.fulfill({ json: { ok: true, token: "server-token", name: "01.jpg" } }));
  await page.route("**/api/upload/finish", (route) =>
    route.fulfill({
      json: {
        ok: true,
        demo: false,
        folders: [{ label: "Vinted", name: "1018-Cinder Low - White-40-Good", url: "https://drive.google.com/drive/folders/test-folder" }],
      },
    }),
  );
  await fillPair(page);
  await page.locator("input[type=file]").setInputFiles(jpegFiles(1));
  await expect(page.getByText("01.jpg")).toBeVisible();
  await page.clock.install();
  await page.getByRole("button", { name: "Send photos" }).click();
  await expect(page.getByTestId("upload-status")).toContainText(/Uploading 1 of 1/);
  await page.clock.fastForward(30_000);
  const success = page.getByTestId("upload-success");
  await expect(success.getByRole("heading")).toHaveText("1 of 1 uploaded");
  await expect(success.getByRole("link", { name: "Open in Drive" })).toHaveAttribute("href", "https://drive.google.com/drive/folders/test-folder");
});

test("offers an update when the phone is on an older build", async ({ page }) => {
  await page.route("**/api/version", (route) => route.fulfill({ json: { build: "newer-build" } }));
  const seen = page.waitForResponse((res) => res.url().includes("/api/version"));
  await page.goto("/upload");
  expect(await (await seen).json()).toEqual({ build: "newer-build" });
  await expect(page.getByTestId("app-update")).toContainText("newer-build");
  await expect(page.getByRole("main").getByTestId("app-build")).toBeVisible();
});
