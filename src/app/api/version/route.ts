import { appBuild } from "@/lib/build";

export const dynamic = "force-dynamic";

export function GET() {
  return Response.json(
    { build: appBuild() },
    { headers: { "Cache-Control": "no-store" } },
  );
}
