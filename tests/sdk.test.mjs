import assert from 'node:assert/strict'
import test from 'node:test'
import { createCompressor } from '../src/sdk/index.mjs'
import { createReadSettings, targetOutputOf } from '../src/sdk/settings.mjs'
import { SDK_ASSETS } from '../src/sdk/index.mjs'

function fileOf(name, size, type = '') {
  return {
    name,
    size,
    type,
    lastModified: 1,
    text: async () => '<svg xmlns="http://www.w3.org/2000/svg"></svg>',
    slice(start, end, sliceType) {
      return { name, size: end - start, type: sliceType || type }
    },
  }
}

function fakeRuntime() {
  const calls = { disposed: 0, heic: 0 }
  return {
    calls,
    assetBase: 'https://cdn.example.com/halo-compress/',
    encoder: {
      wasmBlob: async () => new Blob([new Uint8Array(4)], { type: 'image/jpeg' }),
    },
    pngCodec: {
      quantizePng: async () => new Uint8Array(16),
      optimisePng: async () => new Blob([new Uint8Array(3)], { type: 'image/png' }),
      encodePng: async () => new Blob([new Uint8Array(5)], { type: 'image/png' }),
    },
    core: {
      coreAnalyze: async () => ({ width: 2, height: 2 }),
      corePlan: async () => ({ colors: [16], dither: 1, oxipngLevel: 2, preferLossless: true }),
      coreCompare: async () => ({ accepted: true, mae: 0, edgeError: 0 }),
      coreJpegPlan: async () => ({ qualities: [80] }),
      coreWebpPlan: async () => ({ qualities: [80] }),
      coreAvifPlan: async () => ({ qualities: [40] }),
      coreAdvise: async () => ({ format: 'jpg', quality: 80 }),
    },
    pngcrushPromise: Promise.resolve(async (blob) => blob),
    ensureHeic: async () => { calls.heic += 1 },
    dispose() { calls.disposed += 1 },
  }
}

function fakeDecode(encodedSize = 4) {
  const pixels = new Uint8ClampedArray(16)
  return {
    readBitmap: async () => ({ width: 2, height: 2, close() {} }),
    createCanvas() {
      return {
        width: 0,
        height: 0,
        getContext() {
          return {
            imageSmoothingEnabled: false,
            imageSmoothingQuality: '',
            fillStyle: '',
            fillRect() {},
            drawImage() {},
            getImageData() { return { data: pixels, width: 2, height: 2 } },
          }
        },
      }
    },
    paletteError: async () => 0,
    decodeEncoded: async () => new Uint8Array(16),
    canvasBlob: async () => new Blob([new Uint8Array(encodedSize)]),
  }
}

test('SDK settings default to smart original-format compression', () => {
  const read = createReadSettings()
  const settings = read()
  assert.equal(settings.mode, 'smart')
  assert.equal(settings.level, 3)
  assert.equal(settings.sizeMode, 'original')
  assert.equal(targetOutputOf({ name: 'photo.png', type: 'image/png' }), 'png')
  assert.equal(targetOutputOf({ name: 'photo.heic', type: 'image/heic' }), 'jpg')
  assert.equal(createReadSettings({ format: 'jpeg', mode: 'level', level: 9 })().targetOutputFor({ name: 'a.png' }), 'jpg')
  assert.equal(createReadSettings({ mode: 'level', level: 9 })().level, 3)
  assert.equal(createReadSettings({ keepGifOriginal: true })().keepGifOriginal(), true)
})

test('createCompressor returns a named blob and can be disposed', async () => {
  const runtime = fakeRuntime()
  const compressor = createCompressor({
    runtime,
    decode: fakeDecode(4),
    paintFrame: async () => {},
    features: { jpegOptimizer: false, pngOptimizer: false, webpOptimizer: false },
  })
  const file = fileOf('cover.jpg', 20, 'image/jpeg')
  const result = await compressor.compress(file, { mode: 'custom', format: 'jpg', quality: 70 })
  assert.equal(result.name, 'cover.jpg')
  assert.equal(result.originalSize, 20)
  assert.equal(result.size, 4)
  assert.equal(result.keptOriginal, false)
  assert.equal(compressor.assetBase, 'https://cdn.example.com/halo-compress/')
  compressor.dispose()
  assert.equal(runtime.calls.disposed, 1)
})

test('an animated GIF can be kept, and HEIC asks the runtime for a decoder', async () => {
  const runtime = fakeRuntime()
  const compressor = createCompressor({
    runtime,
    decode: fakeDecode(),
    paintFrame: async () => {},
  })
  const gif = fileOf('motion.gif', 12, 'image/gif')
  const kept = await compressor.compress(gif, { keepGifOriginal: true })
  assert.equal(kept.name, 'motion.gif')
  assert.equal(kept.keptOriginal, true)
  assert.match(kept.notice, /原 GIF/)

  const heic = fileOf('shot.heic', 30, 'image/heic')
  await compressor.compress(heic, { mode: 'custom', format: 'jpg', quality: 80 })
  assert.equal(runtime.calls.heic, 1)
})

test('compressAll reports each file and the packaged asset list stays explicit', async () => {
  const runtime = fakeRuntime()
  const compressor = createCompressor({
    runtime,
    decode: fakeDecode(3),
    paintFrame: async () => {},
    features: { jpegOptimizer: false },
  })
  const seen = []
  const results = await compressor.compressAll(
    [fileOf('a.jpg', 10, 'image/jpeg'), fileOf('b.jpg', 11, 'image/jpeg')],
    { mode: 'level', level: 2, format: 'jpg' },
    { onFileDone: (result) => seen.push(result.name) },
  )
  assert.deepEqual(results.map((item) => item.name), ['a.jpg', 'b.jpg'])
  assert.deepEqual(seen, ['a.jpg', 'b.jpg'])
  assert.deepEqual(SDK_ASSETS, ['codecs/', 'halo-compress-core/', 'heic-to.js'])
})

test('SVG compression uses the injected optimizer', async () => {
  const runtime = fakeRuntime()
  const compressor = createCompressor({
    runtime,
    decode: fakeDecode(),
    paintFrame: async () => {},
    optimizeSvg: (source) => ({ data: source.replace(' xmlns="http://www.w3.org/2000/svg"', '') }),
  })
  const svg = fileOf('icon.svg', 80, 'image/svg+xml')
  const result = await compressor.compress(svg, { format: 'svg' })
  assert.equal(result.name, 'icon.svg')
  assert.ok(result.size < svg.size)
})
