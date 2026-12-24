import { deflateSync } from 'node:zlib';

function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j += 1) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const typeBuf = Buffer.from(type, 'ascii');
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])));
  return Buffer.concat([len, typeBuf, data, crc]);
}

function encodePng(width: number, height: number, rgba: Buffer): Buffer {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const dest = y * (width * 4 + 1);
    raw[dest] = 0;
    rgba.copy(raw, dest + 1, y * width * 4, (y + 1) * width * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function setPixel(rgba: Buffer, w: number, x: number, y: number, r: number, g: number, b: number) {
  if (x < 0 || y < 0 || x >= w) return;
  const i = (y * w + x) * 4;
  rgba[i] = r;
  rgba[i + 1] = g;
  rgba[i + 2] = b;
  rgba[i + 3] = 255;
}

/** Varied 96×96 scene thumbnails so calendar cells are not a solid color. */
export function makeSeedScenePng(index: number): Buffer {
  const w = 96;
  const h = 96;
  const rgba = Buffer.alloc(w * h * 4);
  const scenes = [
    { sky: [92, 148, 196], ground: [46, 92, 58], accent: [232, 196, 92] },
    { sky: [232, 168, 112], ground: [120, 72, 48], accent: [255, 236, 210] },
    { sky: [28, 36, 64], ground: [18, 22, 34], accent: [220, 226, 240] },
    { sky: [168, 196, 168], ground: [72, 108, 64], accent: [240, 220, 120] },
    { sky: [196, 120, 132], ground: [64, 48, 56], accent: [255, 214, 170] },
    { sky: [120, 168, 188], ground: [48, 84, 108], accent: [236, 244, 248] },
    { sky: [214, 186, 132], ground: [96, 78, 52], accent: [88, 56, 40] },
  ];
  const scene = scenes[index % scenes.length];
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const t = y / (h - 1);
      const src = t < 0.58 ? scene.sky : scene.ground;
      const shade = t < 0.58 ? 1 - t * 0.15 : 0.92;
      setPixel(
        rgba,
        w,
        x,
        y,
        Math.round(src[0] * shade),
        Math.round(src[1] * shade),
        Math.round(src[2] * shade),
      );
    }
  }
  const cx = 28 + ((index * 13) % 40);
  const cy = 22 + ((index * 7) % 18);
  for (let y = cy - 10; y <= cy + 10; y += 1) {
    for (let x = cx - 10; x <= cx + 10; x += 1) {
      if ((x - cx) ** 2 + (y - cy) ** 2 <= 100) {
        setPixel(rgba, w, x, y, scene.accent[0], scene.accent[1], scene.accent[2]);
      }
    }
  }
  if (index % 2 === 0) {
    for (let y = 62; y < 88; y += 1) {
      for (let x = 18; x < 46; x += 1) {
        setPixel(rgba, w, x, y, 54 + (index % 5) * 12, 42, 36);
      }
    }
  } else {
    for (let y = 58; y < 90; y += 1) {
      const half = Math.round((y - 58) * 0.7);
      for (let x = 48 - half; x <= 48 + half; x += 1) {
        setPixel(rgba, w, x, y, 36, 78 + (index % 4) * 10, 48);
      }
    }
  }
  return encodePng(w, h, rgba);
}
