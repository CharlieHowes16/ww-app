import { existsSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import sharp from "sharp";

const custom = "public/brand/custom-mark.png";
const source = existsSync(custom) ? custom : "public/brand/mark.svg";

await mkdir("public/icons", { recursive: true });

async function png(size, file, pad = 0) {
  const inner = size - pad * 2;
  const image = sharp(source).resize(inner, inner).png();
  if (!pad) {
    await image.toFile(file);
    return;
  }
  await sharp({
    create: { width: size, height: size, channels: 4, background: "#14151A" },
  })
    .composite([{ input: await image.toBuffer(), gravity: "centre" }])
    .png()
    .toFile(file);
}

await png(32, "public/icons/favicon-32.png");
await png(180, "public/icons/apple-touch-icon.png");
await png(192, "public/icons/icon-192.png");
await png(512, "public/icons/icon-512.png");
await png(512, "public/icons/icon-maskable-512.png", 48);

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
