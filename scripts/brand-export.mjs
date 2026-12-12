import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const SOURCE_SVG = path.join(ROOT, 'apps', 'site', 'public', 'brand', 'rf-icon-dark.svg');
const APP_DIR = path.join(ROOT, 'apps', 'site', 'src', 'app');
const BRAND_DIR = path.join(ROOT, 'apps', 'site', 'public', 'brand');

async function renderSquareIcon(size, bgColor = '#050507') {
  const paddingRatio = size <= 32 ? 0.1 : 0.14;
  const innerSize = Math.max(12, Math.round(size * (1 - paddingRatio * 2)));
  const offset = Math.floor((size - innerSize) / 2);

  const glyphPng = await sharp(SOURCE_SVG, { density: 300 })
    .resize(innerSize, innerSize, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toBuffer();

  return sharp({
    create: {
      width: size,
      height: size,
      channels: 4,
      background: bgColor,
    },
  })
    .composite([{ input: glyphPng, top: offset, left: offset }])
    .png()
    .toBuffer();
}

function encodePngIco(entries) {
  const headerSize = 6;
  const dirEntrySize = 16;
  let offset = headerSize + entries.length * dirEntrySize;

  const header = Buffer.alloc(headerSize);
  header.writeUInt16LE(0, 0); // Reserved
  header.writeUInt16LE(1, 2); // Icon type
  header.writeUInt16LE(entries.length, 4);

  const dirBuffers = [];
  const dataBuffers = [];

  for (const { size, buffer } of entries) {
    const dir = Buffer.alloc(dirEntrySize);
    dir.writeUInt8(size >= 256 ? 0 : size, 0);
    dir.writeUInt8(size >= 256 ? 0 : size, 1);
    dir.writeUInt8(0, 2);
    dir.writeUInt8(0, 3);
    dir.writeUInt16LE(1, 4);
    dir.writeUInt16LE(32, 6);
    dir.writeUInt32LE(buffer.length, 8);
    dir.writeUInt32LE(offset, 12);

    dirBuffers.push(dir);
    dataBuffers.push(buffer);
    offset += buffer.length;
  }

  return Buffer.concat([header, ...dirBuffers, ...dataBuffers]);
}

async function main() {
  await fs.mkdir(APP_DIR, { recursive: true });
  await fs.mkdir(BRAND_DIR, { recursive: true });

  const [ico16, ico32, ico48, apple180, pwa192, pwa512] = await Promise.all([
    renderSquareIcon(16),
    renderSquareIcon(32),
    renderSquareIcon(48),
    renderSquareIcon(180),
    renderSquareIcon(192),
    renderSquareIcon(512),
  ]);

  const icoBuffer = encodePngIco([
    { size: 16, buffer: ico16 },
    { size: 32, buffer: ico32 },
    { size: 48, buffer: ico48 },
  ]);

  await Promise.all([
    fs.writeFile(path.join(APP_DIR, 'favicon.ico'), icoBuffer),
    fs.writeFile(path.join(APP_DIR, 'apple-icon.png'), apple180),
    fs.writeFile(path.join(BRAND_DIR, 'icon-192.png'), pwa192),
    fs.writeFile(path.join(BRAND_DIR, 'icon-512.png'), pwa512),
  ]);

  console.log('Generated RenderForge favicon and app icons successfully.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
