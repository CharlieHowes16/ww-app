import { googleHttpStatus } from "@/lib/errors";
import { depopFromVinted } from "@/lib/pricing";
import { startUpload } from "@/lib/google";
import { formatPriceForFolder, validateSubmission } from "@/lib/upload";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const checked = validateSubmission({
    title: String(body.title || ""),
    price: body.price,
    size: String(body.size || ""),
    gender: String(body.gender || ""),
    condition: String(body.condition || ""),
    conditionNote: String(body.conditionNote || ""),
    category: String(body.category || ""),
    platforms: Array.isArray(body.platforms) ? body.platforms.map(String) : [],
    botNote: String(body.botNote || ""),
    photoCount: Number(body.photoCount),
    sku: String(body.sku || ""),
  });
  if ("error" in checked) return Response.json({ error: checked.error }, { status: 400 });
  const value = checked.value;
  try {
    const priceLabel = formatPriceForFolder(value.priceGbp);
    const depop = depopFromVinted(Number(value.priceGbp));
    const roles = Array.isArray(body.photoRoles) ? body.photoRoles.map(String) : [];
    const result = await startUpload({
      sku: String(value.sku),
      title: String(value.title),
      priceLabel,
      condition: String(value.condition),
      platforms: value.platforms as string[],
      photoCount: Number(value.photoCount),
      clientId: String(body.clientId || ""),
      details: {
        sku: String(value.sku),
        title: String(value.title),
        priceGbp: Number(value.priceGbp),
        price: priceLabel,
        depopPriceGbp: depop,
        depopPrice: depop == null ? "" : String(depop),
        size: String(value.size),
        gender: String(value.gender),
        condition: String(value.condition),
        conditionNote: String(value.conditionNote),
        category: String(value.category),
        platforms: value.platforms as string[],
        botNote: String(value.botNote),
        photoRoles: roles,
        matchedRow: {
          sheet: "Inventory Tracker",
          rowNumber: Number(body.rowNumber) || null,
          cells: {
            SKU: String(value.sku),
            ITEM: String(body.item || ""),
          },
        },
      },
    });
    return Response.json({ ok: true, ...result });
  } catch (err) {
    const error = err instanceof Error ? err.message : "Could not start the upload.";
    return Response.json({ error }, { status: googleHttpStatus(error, 400) });
  }
}
