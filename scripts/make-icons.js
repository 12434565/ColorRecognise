const fs = require("fs");
const path = require("path");
const zlib = require("zlib");

const sizes = [16, 32, 48, 128];
const outDir = path.join(__dirname, "..", "icons");
fs.mkdirSync(outDir, { recursive: true });

for (const size of sizes) {
  fs.writeFileSync(path.join(outDir, `icon${size}.png`), makePng(size));
}

function makePng(size) {
  const data = Buffer.alloc((size * 4 + 1) * size);

  for (let y = 0; y < size; y++) {
    data[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const index = y * (size * 4 + 1) + 1 + x * 4;
      const pixel = pixelAt(size, x, y);
      data[index] = pixel[0];
      data[index + 1] = pixel[1];
      data[index + 2] = pixel[2];
      data[index + 3] = pixel[3];
    }
  }

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr(size)),
    chunk("IDAT", zlib.deflateSync(data)),
    chunk("IEND", Buffer.alloc(0))
  ]);
}

function pixelAt(size, x, y) {
  const radius = size * 0.2;
  const inside = insideRoundRect(x + 0.5, y + 0.5, 0, 0, size, size, radius);
  if (!inside) return [0, 0, 0, 0];

  const center = (size - 1) / 2;
  const line = Math.max(1, Math.round(size * 0.08));
  const dot = Math.max(2, Math.round(size * 0.15));
  const isCross = Math.abs(x - center) <= line / 2 || Math.abs(y - center) <= line / 2;
  const dx = x - size * 0.72;
  const dy = y - size * 0.72;
  const isDot = dx * dx + dy * dy <= dot * dot;

  if (isDot) return [250, 204, 21, 255];
  if (isCross) return [255, 255, 255, 255];
  return [29, 111, 220, 255];
}

function insideRoundRect(x, y, left, top, width, height, radius) {
  const rx = x < left + radius ? left + radius : x > left + width - radius ? left + width - radius : x;
  const ry = y < top + radius ? top + radius : y > top + height - radius ? top + height - radius : y;
  return (x - rx) ** 2 + (y - ry) ** 2 <= radius ** 2;
}

function ihdr(size) {
  const buffer = Buffer.alloc(13);
  buffer.writeUInt32BE(size, 0);
  buffer.writeUInt32BE(size, 4);
  buffer[8] = 8;
  buffer[9] = 6;
  return buffer;
}

function chunk(type, data) {
  const name = Buffer.from(type);
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([name, data])), 0);
  return Buffer.concat([length, name, data, crc]);
}

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let i = 0; i < 8; i++) {
      crc = crc & 1 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}
