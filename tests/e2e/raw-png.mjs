import { deflateSync } from 'node:zlib'

function crc32(bytes) {
  let crc = 0xffffffff
  for (const byte of bytes) {
    crc ^= byte
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0)
  }
  return (crc ^ 0xffffffff) >>> 0
}

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type), data])
  const out = Buffer.alloc(12 + data.length)
  out.writeUInt32BE(data.length, 0)
  body.copy(out, 4)
  out.writeUInt32BE(crc32(body), 8 + data.length)
  return out
}

/** Deterministic noisy PNG. Large enough that main-thread ImageQuant/OxiPNG used to block. */
export function noisyPng(width = 2560, height = 1440) {
  const row = width * 4 + 1
  const raw = Buffer.alloc(row * height)
  let state = 0x12345678
  const next = () => {
    state ^= state << 13
    state ^= state >>> 17
    state ^= state << 5
    return state >>> 0
  }
  for (let y = 0; y < height; y += 1) {
    const start = y * row
    raw[start] = 0
    for (let x = 0; x < width; x += 1) {
      const i = start + 1 + x * 4
      const sample = next()
      raw[i] = sample & 255
      raw[i + 1] = (sample >>> 8) & 255
      raw[i + 2] = (sample >>> 16) & 255
      raw[i + 3] = 255
    }
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8
  ihdr[9] = 6
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 1 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}
