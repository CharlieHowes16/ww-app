import { googleHttpStatus } from "@/lib/errors";
import { loadBooks } from "@/lib/google";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const fresh = new URL(request.url).searchParams.get("fresh") === "1";
  try {
    const result = await loadBooks(fresh);
    return Response.json({
      ok: true,
      source: result.source,
      syncedAt: result.syncedAt,
      warning: result.warning,
      books: result.payload,
    });
  } catch (err) {
    const error = err instanceof Error ? err.message : "Could not load the books.";
    return Response.json({ error }, { status: googleHttpStatus(error, 502) });
  }
}
