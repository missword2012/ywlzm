// Renders the PWA / favicon PNGs from the in-game pixel templates, so the icon always matches the art.
// Run: npm run icons   (needs Node 22+, uses --experimental-strip-types)
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { HERO, PEARL } from '../src/art/templates.ts';
import { HERO_PALETTE } from '../src/core/data.ts';

type RGBA = [number, number, number, number];
const hex = (h: string, a = 255): RGBA => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16), a];

class Img {
  size: number;
  data: Uint8Array;
  constructor(size: number) {
    this.size = size;
    this.data = new Uint8Array(size * size * 4);
  }
  set(x: number, y: number, c: RGBA): void {
    if (x < 0 || y < 0 || x >= this.size || y >= this.size) return;
    this.data.set(c, (y * this.size + x) * 4);
  }
  rect(x: number, y: number, w: number, h: number, c: RGBA): void {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.set(i, j, c);
  }
  sprite(grid: string[], pal: Record<string, string>, ox: number, oy: number, scale: number): void {
    grid.forEach((row, y) => {
      [...row].forEach((ch, x) => {
        if (pal[ch]) this.rect(ox + x * scale, oy + y * scale, scale, scale, hex(pal[ch]));
      });
    });
  }
}

/** Background: pink with soft vertical gradient; `radius` > 0 rounds the corners (transparent outside). */
function background(img: Img, radius: number): void {
  const top = hex('#ffe6f1');
  const bottom = hex('#ffc1da');
  const s = img.size;
  for (let y = 0; y < s; y++) {
    const t = y / s;
    const c: RGBA = [0, 1, 2].map((i) => Math.round(top[i] + (bottom[i] - top[i]) * t)).concat(255) as RGBA;
    for (let x = 0; x < s; x++) {
      const dx = Math.max(radius - x, x - (s - 1 - radius), 0);
      const dy = Math.max(radius - y, y - (s - 1 - radius), 0);
      if (radius && dx * dx + dy * dy > radius * radius) continue;
      img.set(x, y, c);
    }
  }
}

/** Hero in the middle and a pearl in the corner. `safe` shrinks the art for maskable icons. */
function icon(size: number, { radius = 0, safe = 1 } = {}): Img {
  const img = new Img(size);
  background(img, radius);
  const heroScale = Math.max(1, Math.floor((size * 0.62 * safe) / 16));
  const hx = Math.floor((size - 16 * heroScale) / 2);
  const hy = Math.floor((size - 16 * heroScale) / 2 + size * 0.02);
  img.sprite(HERO, HERO_PALETTE, hx, hy, heroScale);
  const pScale = Math.max(1, Math.floor(heroScale * 0.7));
  const pearlPal = { o: '#5a3344', p: '#ff4f73', w: '#ffffff', d: '#c93556' };
  img.sprite(PEARL, pearlPal, hx + 16 * heroScale - 5 * pScale, hy + 16 * heroScale - 7 * pScale, pScale);
  return img;
}

const CRC = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf: Uint8Array): number => {
  let c = 0xffffffff;
  for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};

function png(img: Img): Buffer {
  const s = img.size;
  const raw = new Uint8Array(s * (s * 4 + 1));
  for (let y = 0; y < s; y++) {
    raw[y * (s * 4 + 1)] = 0; // filter: none
    raw.set(img.data.subarray(y * s * 4, (y + 1) * s * 4), y * (s * 4 + 1) + 1);
  }
  const chunk = (type: string, data: Uint8Array): Buffer => {
    const td = Buffer.concat([Buffer.from(type, 'ascii'), Buffer.from(data)]);
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(td));
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(s, 0);
  ihdr.writeUInt32BE(s, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', new Uint8Array()),
  ]);
}

const out = new URL('../public/icons/', import.meta.url);
const files: [string, Img][] = [
  ['icon-192.png', icon(192, { radius: 36 })],
  ['icon-512.png', icon(512, { radius: 96 })],
  ['icon-maskable-512.png', icon(512, { safe: 0.75 })],
  ['apple-touch-icon.png', icon(180)],
  ['favicon-64.png', icon(64, { radius: 12 })],
];
for (const [name, img] of files) {
  writeFileSync(new URL(name, out), png(img));
  console.log('wrote public/icons/' + name);
}
