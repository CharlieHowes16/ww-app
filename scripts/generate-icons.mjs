import { existsSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import sharp from "sharp";

const custom = "public/brand/custom-mark.png";
const source = existsSync(custom) ? custom : "public/brand/mark.svg";

await mkdir("public/icons", { recursive: true });

const tile = "#000000";

async function sized(size, pad = 0) {
  const inner = size - pad * 2;
  return sharp(source)
    .resize(inner, inner, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toBuffer();
}

async function png(size, file, { pad = 0, opaque = false } = {}) {
  const mark = await sized(size, pad);
  let image = sharp({
    create: { width: size, height: size, channels: 4, background: opaque || pad ? tile : { r: 0, g: 0, b: 0, alpha: 0 } },
  }).composite([{ input: mark, gravity: "centre" }]);
  if (opaque) image = image.flatten({ background: tile });
  await image.png().toFile(file);
}

await png(32, "public/icons/favicon-32.png");
await png(180, "public/icons/apple-touch-icon.png", { opaque: true });
await png(192, "public/icons/icon-192.png");
await png(512, "public/icons/icon-512.png");
await png(512, "public/icons/icon-maskable-512.png", { pad: 64, opaque: true });

const { writeFile } = await import("node:fs/promises");
const fav = await sharp("public/icons/favicon-32.png").png().toBuffer();
const header = Buffer.alloc(6);
header.writeUInt16LE(0, 0);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(1, 4);
const entry = Buffer.alloc(16);
entry.writeUInt8(32, 0);
entry.writeUInt8(32, 1);
entry.writeUInt16LE(1, 4);
entry.writeUInt16LE(32, 6);
entry.writeUInt32LE(fav.length, 8);
entry.writeUInt32LE(22, 12);
await writeFile("public/favicon.ico", Buffer.concat([header, entry, fav]));

console.log(`Icons written from ${source}`);
