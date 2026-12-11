import { appBuild } from "@/lib/build";

export const dynamic = "force-dynamic";

/**
 * The worker does not intercept fetches. A pass-through fetch handler on an
 * iPhone home-screen app can leave requests pending forever, including the
 * check for a new worker. The build id is in the script so each deploy is a
 * new worker, which clears any Cache Storage an older worker left behind.
 */
export function GET() {
  const build = appBuild().replace(/[^a-zA-Z0-9._-]/g, "") || "local";
  const body = `/* Wearwhile ${build} */
const BUILD = ${JSON.stringify(build)};
self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});
self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.map((key) => caches.delete(key)));
    await self.clients.claim();
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of windows) client.postMessage({ type: "ww-build", build: BUILD });
  })());
});
self.addEventListener("message", (event) => {
  if (event.data === "ww-version" && event.source) event.source.postMessage({ type: "ww-build", build: BUILD });
});
`;
  return new Response(body, {
    headers: {
      "Content-Type": "application/javascript; charset=utf-8",
      "Cache-Control": "no-cache",
      "Service-Worker-Allowed": "/",
    },
  });
}
