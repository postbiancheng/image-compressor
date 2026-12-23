/**
 * Deterministic end-to-end fixtures. Pure Node plus the committed MozJPEG/WebP
 * codecs. Outputs are committed; CI does not need to regenerate them.
 *
 * HEIC is intentionally absent: there is no tiny, legally redistributable
 * sample to vendor.
 */
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { mkdir, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { deflateSync, crc32 } from 'node:zlib'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { jpegEncodeOptions } from '../src/compress/jpeg-smart.mjs'
import { webpEncodeOptions } from '../src/compress/webp-smart.mjs'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..')

/** Load a browser codec glue file. Node treats .js as CommonJS in this repo. */
async function loadCodec(jsName, wasmName) {
  globalThis.self = globalThis
  if (!globalThis.location) globalThis.location = { href: 'http://127.0.0.1/codec.mjs' }
  const dir = mkdtempSync(join(tmpdir(), 'halo-compress-codec-'))
  const script = join(dir, 'codec.mjs')
  writeFileSync(script, readFileSync(join(repoRoot, 'public', 'codecs', jsName)))
  const factory = (await import(pathToFileURL(script).href)).default
  return factory({ wasmBinary: readFileSync(join(repoRoot, 'public', 'codecs', wasmName)) })
}

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'tests', 'e2e', 'fixtures')

function lcg(seed) {
  let state = seed >>> 0
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0
    return state / 4294967296
  }
}

function pngChunk(type, data) {
  const body = Buffer.concat([Buffer.from(type), data])
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length)
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body) >>> 0)
  return Buffer.concat([length, body, crc])
}

/** Stored (zlib level 0) so a lossless PNG pass has something to shrink. */
function png(width, height, channels, pixels) {
  const stride = width * channels
  const raw = Buffer.alloc((stride + 1) * height)
  for (let y = 0; y < height; y += 1) {
    const row = y * (stride + 1)
    raw[row] = 0
    pixels.copy(raw, row + 1, y * stride, (y + 1) * stride)
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8
  ihdr[9] = channels === 4 ? 6 : 2
  const idat = deflateSync(raw, { level: 0 })
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ])
}

function rgb(width, height, paint) {
  const pixels = Buffer.alloc(width * height * 3)
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const [r, g, b] = paint(x, y)
      const index = (y * width + x) * 3
      pixels[index] = r
      pixels[index + 1] = g
      pixels[index + 2] = b
    }
  }
  return png(width, height, 3, pixels)
}

function rgbaPhoto(width, height) {
  const rand = lcg(0x51ed)
  const data = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const index = (y * width + x) * 4
      data[index] = Math.min(255, Math.round((x / width) * 180 + rand() * 50))
      data[index + 1] = Math.min(255, Math.round((y / height) * 140 + rand() * 40))
      data[index + 2] = Math.min(255, Math.round(30 + rand() * 90))
      data[index + 3] = 255
    }
  }
  return data
}

function gifLzw(minCodeSize, input) {
  const clearCode = 1 << minCodeSize
  const eoiCode = clearCode + 1
  let codeSize = minCodeSize + 1
  let nextCode = eoiCode + 1
  const table = new Map()
  const reset = () => {
    table.clear()
    for (let index = 0; index < clearCode; index += 1) table.set(String(index), index)
    nextCode = eoiCode + 1
    codeSize = minCodeSize + 1
  }
  const bytes = []
  let acc = 0
  let bits = 0
  const writeCode = (code) => {
    acc |= code << bits
    bits += codeSize
    while (bits >= 8) {
      bytes.push(acc & 255)
      acc >>>= 8
      bits -= 8
    }
  }
  reset()
  writeCode(clearCode)
  let word = ''
  for (const symbol of input) {
    const next = word === '' ? String(symbol) : `${word},${symbol}`
    if (table.has(next)) {
      word = next
      continue
    }
    writeCode(table.get(word))
    if (nextCode === 4096) {
      writeCode(clearCode)
      reset()
    } else {
      if (nextCode >= (1 << codeSize) && codeSize < 12) codeSize += 1
      table.set(next, nextCode)
      nextCode += 1
    }
    word = String(symbol)
  }
  if (word !== '') writeCode(table.get(word))
  writeCode(eoiCode)
  if (bits > 0) bytes.push(acc & 255)
  return Buffer.from(bytes)
}

function gif(width, height, indices, palette) {
  const colorBits = Math.max(2, Math.ceil(Math.log2(palette.length)))
  const tableSize = 1 << colorBits
  const screen = Buffer.alloc(7)
  screen.writeUInt16LE(width, 0)
  screen.writeUInt16LE(height, 2)
  screen[4] = 0x80 | ((colorBits - 1) << 4) | (colorBits - 1)
  const colors = Buffer.alloc(tableSize * 3)
  palette.forEach(([r, g, b], index) => {
    colors[index * 3] = r
    colors[index * 3 + 1] = g
    colors[index * 3 + 2] = b
  })
  const descriptor = Buffer.alloc(10)
  descriptor[0] = 0x2c
  descriptor.writeUInt16LE(width, 5)
  descriptor.writeUInt16LE(height, 7)
  const lzw = gifLzw(colorBits, indices)
  const blocks = [Buffer.from([colorBits])]
  for (let offset = 0; offset < lzw.length; offset += 255) {
    const slice = lzw.subarray(offset, offset + 255)
    blocks.push(Buffer.from([slice.length]), slice)
  }
  blocks.push(Buffer.from([0, 0x3b]))
  return Buffer.concat([Buffer.from('GIF89a'), screen, colors, descriptor, ...blocks])
}

function gifSubBlocks(lzw) {
  const blocks = []
  for (let offset = 0; offset < lzw.length; offset += 255) {
    const slice = lzw.subarray(offset, offset + 255)
    blocks.push(Buffer.from([slice.length]), slice)
  }
  blocks.push(Buffer.from([0]))
  return Buffer.concat(blocks)
}

function gifFrame(width, height, indices, colorBits, delayCs) {
  const control = Buffer.from([0x21, 0xf9, 0x04, 0x08, delayCs & 255, (delayCs >> 8) & 255, 0x00, 0x00])
  const descriptor = Buffer.alloc(10)
  descriptor[0] = 0x2c
  descriptor.writeUInt16LE(width, 5)
  descriptor.writeUInt16LE(height, 7)
  const lzw = gifLzw(colorBits, indices)
  return Buffer.concat([control, descriptor, Buffer.from([colorBits]), gifSubBlocks(lzw)])
}

/** Two-frame GIF. The single-frame helper above stays untouched so anim.gif bytes do not move. */
function animatedGif(width, height, frames, palette) {
  const colorBits = Math.max(2, Math.ceil(Math.log2(palette.length)))
  const tableSize = 1 << colorBits
  const screen = Buffer.alloc(7)
  screen.writeUInt16LE(width, 0)
  screen.writeUInt16LE(height, 2)
  screen[4] = 0x80 | ((colorBits - 1) << 4) | (colorBits - 1)
  const colors = Buffer.alloc(tableSize * 3)
  palette.forEach(([r, g, b], index) => {
    colors[index * 3] = r
    colors[index * 3 + 1] = g
    colors[index * 3 + 2] = b
  })
  const loop = Buffer.concat([
    Buffer.from([0x21, 0xff, 0x0b]),
    Buffer.from('NETSCAPE2.0'),
    Buffer.from([0x03, 0x01, 0x00, 0x00, 0x00]),
  ])
  return Buffer.concat([
    Buffer.from('GIF89a'),
    screen,
    colors,
    loop,
    ...frames.map((frame, index) => gifFrame(width, height, frame, colorBits, index === 0 ? 10 : 20)),
    Buffer.from([0x3b]),
  ])
}

const svg = `<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<!-- e2e fixture: verbose on purpose so SVGO has redundant markup to remove -->
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="64px" height="48px" viewBox="0 0 64 48" version="1.1" id="e2e-icon">
  <title>e2e icon</title>
  <desc>flat graphic used by the browser compression test</desc>
  <metadata>generator=scripts/generate-e2e-fixtures.mjs</metadata>
  <g id="layer" transform="translate(0, 0)" opacity="1" fill-opacity="1" stroke="none">
    <rect x="0" y="0" width="64" height="48" fill="#2244aa" fill-opacity="1" stroke="none" stroke-width="0" />
    <rect x="0" y="0" width="64" height="48" fill="#2244aa" fill-opacity="1" stroke="none" stroke-width="0" />
    <circle cx="32" cy="24" r="12" fill="#ffcc00" fill-opacity="1" stroke="none" />
    <circle cx="32" cy="24" r="12" fill="#ffcc00" fill-opacity="1" stroke="none" />
  </g>
</svg>
`

async function main() {
  await mkdir(join(root, 'same-name', 'a'), { recursive: true })
  await mkdir(join(root, 'same-name', 'b'), { recursive: true })

  const photo = rgbaPhoto(96, 64)
  const photoRgb = Buffer.alloc(96 * 64 * 3)
  for (let pixel = 0; pixel < 96 * 64; pixel += 1) {
    photoRgb[pixel * 3] = photo[pixel * 4]
    photoRgb[pixel * 3 + 1] = photo[pixel * 4 + 1]
    photoRgb[pixel * 3 + 2] = photo[pixel * 4 + 2]
  }

  const files = new Map()
  files.set('photo.png', png(96, 64, 3, photoRgb))
  files.set('flat.png', rgb(96, 64, (x, y) => {
    const band = Math.floor(x / 24) + Math.floor(y / 32) * 2
    return [[20, 90, 180], [230, 70, 40], [240, 210, 40], [30, 150, 80]][band % 4]
  }))
  const alpha = Buffer.alloc(64 * 48 * 4)
  for (let y = 0; y < 48; y += 1) {
    for (let x = 0; x < 64; x += 1) {
      const index = (y * 64 + x) * 4
      const on = ((x >> 3) + (y >> 3)) % 2 === 0
      alpha[index] = on ? 200 : 0
      alpha[index + 1] = on ? 40 : 0
      alpha[index + 2] = on ? 60 : 0
      alpha[index + 3] = on ? 255 : 0
    }
  }
  files.set('alpha.png', png(64, 48, 4, alpha))
  files.set('same-name/a/dup.png', rgb(16, 16, () => [180, 30, 40]))
  files.set('same-name/b/dup.png', rgb(20, 12, () => [30, 90, 180]))

  const palette = [[255, 255, 255], [20, 20, 20], [220, 40, 40], [40, 90, 200]]
  const indices = []
  for (let y = 0; y < 24; y += 1) {
    for (let x = 0; x < 32; x += 1) indices.push((Math.floor(x / 8) + Math.floor(y / 8)) % 4)
  }
  files.set('anim.gif', gif(32, 24, indices, palette))
  const motion = []
  for (let y = 0; y < 8; y += 1) {
    for (let x = 0; x < 8; x += 1) motion.push((x + y) % 2)
  }
  const motionNext = motion.map((index) => index ^ 1)
  files.set('motion.gif', animatedGif(8, 8, [motion, motionNext], [[255, 255, 255], [20, 20, 20], [220, 40, 40], [40, 90, 200]]))
  files.set('icon.svg', Buffer.from(svg))

  const jpeg = await loadCodec('mozjpeg/mozjpeg_enc.js', 'mozjpeg/mozjpeg_enc.wasm')
  const webp = await loadCodec('webp/webp_enc.js', 'webp/webp_enc.wasm')
  const rgba = new Uint8Array(photo.buffer, photo.byteOffset, photo.byteLength)
  files.set('hq.jpg', Buffer.from(jpeg.encode(rgba, 96, 64, jpegEncodeOptions(95))))
  files.set('graphic.webp', Buffer.from(webp.encode(rgba, 96, 64, webpEncodeOptions(98))))

  let total = 0
  for (const [name, bytes] of files) {
    const path = join(root, name)
    await mkdir(dirname(path), { recursive: true })
    await writeFile(path, bytes)
    total += bytes.length
    console.log(`${name}\t${bytes.length}`)
  }
  const dupA = files.get('same-name/a/dup.png').length
  const dupB = files.get('same-name/b/dup.png').length
  if (dupA === dupB) throw new Error('dup.png fixtures must differ in size so both are queued')
  if (total > 1024 * 1024) throw new Error(`fixtures are ${total} bytes, over 1MB`)
  console.log(`total\t${total}`)
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
