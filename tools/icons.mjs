// Bespoke minimalist editorial icon for zh-convert:
// Warm cream paper folio emblem with crisp bidirectional transfer arrows on celadon ink ground.
import { deflateSync, crc32 } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

function u32(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n >>> 0);
  return b;
}

function chunk(type, data) {
  const payload = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  return Buffer.concat([u32(data.length), payload, u32(crc32(payload))]);
}

function sdfRoundRect(px, py, cx, cy, hw, hh, r) {
  const dx = Math.abs(px - cx) - (hw - r);
  const dy = Math.abs(py - cy) - (hh - r);
  return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - r;
}

function sdfSegment(px, py, ax, ay, bx, by) {
  const pax = px - ax, pay = py - ay;
  const bax = bx - ax, bay = by - ay;
  const h = Math.max(0, Math.min(1, (pax * bax + pay * bay) / (bax * bax + bay * bay)));
  return Math.hypot(pax - bax * h, pay - bay * h);
}

function blend(bg, fg, alpha) {
  const a = Math.max(0, Math.min(1, alpha));
  return [
    Math.round(bg[0] * (1 - a) + fg[0] * a),
    Math.round(bg[1] * (1 - a) + fg[1] * a),
    Math.round(bg[2] * (1 - a) + fg[2] * a)
  ];
}

const BG = [0x2f, 0x55, 0x45];      // deep celadon ink
const PAPER = [0xf4, 0xf1, 0xea];   // warm unbleached linen
const PAPER_DIM = [0x4c, 0x72, 0x62]; // quiet folio outline / back sheet
const ACCENT = [0xe8, 0xb8, 0x6d];  // editorial amber bar

mkdirSync('icons', { recursive: true });
for (const size of [180, 192, 512]) {
  const raw = Buffer.alloc((size * 3 + 1) * size);
  const aa = 1.4 / size; // smooth 1.4px anti-aliasing in normalized [0,1] coords

  for (let y = 0; y < size; y++) {
    const rowOff = y * (size * 3 + 1);
    raw[rowOff] = 0;
    const ny = (y + 0.5) / size;
    for (let x = 0; x < size; x++) {
      const nx = (x + 0.5) / size;
      let col = BG;

      // Subtle back card (offset slightly up-right, represents source -> target sheet)
      const backOuter = sdfRoundRect(nx, ny, 0.56, 0.44, 0.23, 0.27, 0.045);
      const backInner = backOuter + 0.024;
      const backStroke = Math.max(backOuter, -backInner);
      col = blend(col, PAPER_DIM, Math.max(0, Math.min(1, (0.5 * aa - backStroke) / aa)));

      // Crisp front cream card (offset slightly down-left)
      const frontCard = sdfRoundRect(nx, ny, 0.45, 0.54, 0.23, 0.27, 0.045);
      const frontMask = Math.max(0, Math.min(1, (0.5 * aa - frontCard) / aa));
      col = blend(col, PAPER, frontMask);

      // Inside front card: editorial ruled text strokes + subtle amber highlight bar + bidirectional arrows
      if (frontMask > 0.01) {
        // Left-aligned fine top rule (suggests manuscript lines)
        const rule1 = sdfSegment(nx, ny, 0.31, 0.38, 0.47, 0.38) - 0.016;
        const rule2 = sdfSegment(nx, ny, 0.31, 0.45, 0.59, 0.45) - 0.016;
        const hl = sdfRoundRect(nx, ny, 0.45, 0.45, 0.145, 0.024, 0.012);
        col = blend(col, ACCENT, frontMask * 0.45 * Math.max(0, Math.min(1, (0.5 * aa - hl) / aa)));
        col = blend(col, BG, frontMask * Math.max(0, Math.min(1, (0.5 * aa - Math.min(rule1, rule2)) / aa)));

        // Crisp bidirectional arrows (top points right, bottom points left)
        const sw = 0.0185;
        const topShaft = sdfSegment(nx, ny, 0.31, 0.57, 0.585, 0.57) - sw;
        const topHead1 = sdfSegment(nx, ny, 0.53, 0.518, 0.585, 0.57) - sw;
        const topHead2 = sdfSegment(nx, ny, 0.53, 0.622, 0.585, 0.57) - sw;
        const botShaft = sdfSegment(nx, ny, 0.315, 0.675, 0.59, 0.675) - sw;
        const botHead1 = sdfSegment(nx, ny, 0.37, 0.623, 0.315, 0.675) - sw;
        const botHead2 = sdfSegment(nx, ny, 0.37, 0.727, 0.315, 0.675) - sw;
        const arrows = Math.min(topShaft, topHead1, topHead2, botShaft, botHead1, botHead2);
        col = blend(col, BG, frontMask * Math.max(0, Math.min(1, (0.5 * aa - arrows) / aa)));
      }

      const off = rowOff + 1 + x * 3;
      raw[off] = col[0];
      raw[off + 1] = col[1];
      raw[off + 2] = col[2];
    }
  }

  const png = Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', Buffer.concat([u32(size), u32(size), Buffer.from([8, 2, 0, 0, 0])])),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ]);
  writeFileSync(`icons/app-${size}.png`, png);
}
console.log('Generated icons/app-180.png, app-192.png, app-512.png');
