import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const BG = [0x0f, 0x0f, 0x0e]; // #0F0F0E
const LIME = [0xd7, 0xf7, 0x5b]; // #D7F75B
const GROOVE = [0xc2, 0xe0, 0x4c]; // subtle groove tint on the vinyl disc

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter type None
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }

  const compressed = zlib.deflateSync(raw, { level: 9 });

  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

/**
 * Draws the Lado B vinyl mark: lime disc with subtle groove and dark center dot on #0F0F0E.
 */
function renderAppMark(size, { maskable = false } = {}) {
  const rgba = Buffer.alloc(size * size * 4);
  const cx = (size - 1) / 2;
  const cy = (size - 1) / 2;

  // Maskable icons keep key artwork inside the 80% safe circle.
  const discRadius = size * (maskable ? 0.31 : 0.37);
  const grooveOuter = discRadius * 0.68;
  const grooveInner = discRadius * 0.61;
  const dotRadius = discRadius * 0.24;
  const aa = 1.25;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dist = Math.hypot(x - cx, y - cy);

      const discAlpha = clamp01((discRadius - dist) / aa + 0.5);
      const dotAlpha = clamp01((dotRadius - dist) / aa + 0.5);

      const grooveOuterAlpha = clamp01((grooveOuter - dist) / aa + 0.5);
      const grooveInnerAlpha = clamp01((grooveInner - dist) / aa + 0.5);
      const grooveAlpha = clamp01(grooveOuterAlpha - grooveInnerAlpha);

      let r = BG[0];
      let g = BG[1];
      let b = BG[2];

      // Composite lime disc over dark background
      r = lerp(r, LIME[0], discAlpha);
      g = lerp(g, LIME[1], discAlpha);
      b = lerp(b, LIME[2], discAlpha);

      // Subtle vinyl groove ring inside disc
      r = lerp(r, GROOVE[0], grooveAlpha * discAlpha);
      g = lerp(g, GROOVE[1], grooveAlpha * discAlpha);
      b = lerp(b, GROOVE[2], grooveAlpha * discAlpha);

      // Center spindle hole in background color
      r = lerp(r, BG[0], dotAlpha);
      g = lerp(g, BG[1], dotAlpha);
      b = lerp(b, BG[2], dotAlpha);

      const offset = (y * size + x) * 4;
      rgba[offset] = Math.round(r);
      rgba[offset + 1] = Math.round(g);
      rgba[offset + 2] = Math.round(b);
      rgba[offset + 3] = 255;
    }
  }

  return encodePng(size, size, rgba);
}

const rootDir = process.cwd();
const outputs = [
  { file: path.join(rootDir, 'public', 'icons', 'icon-192.png'), size: 192, maskable: false },
  { file: path.join(rootDir, 'public', 'icons', 'icon-512.png'), size: 512, maskable: false },
  {
    file: path.join(rootDir, 'public', 'icons', 'icon-512-maskable.png'),
    size: 512,
    maskable: true,
  },
  { file: path.join(rootDir, 'src', 'app', 'apple-icon.png'), size: 180, maskable: false },
];

for (const item of outputs) {
  fs.mkdirSync(path.dirname(item.file), { recursive: true });
  const png = renderAppMark(item.size, { maskable: item.maskable });
  fs.writeFileSync(item.file, png);
  console.log(`Generated ${path.relative(rootDir, item.file)} (${png.length} bytes)`);
}
