import assert from 'node:assert/strict'
import test from 'node:test'
import { avifOptionsForMode, jpegOptionsForMode, webpOptionsForMode } from '../src/compress/encode-options.mjs'
import { compressFile } from '../src/compress/compress-file.mjs'
import { MAX_SVG_BYTES } from '../src/compress/svg-limit.mjs'

const features = {
  pngOptimizer: true,
  jpegOptimizer: true,
  webpOptimizer: true,
  avifOptimizer: false,
  imageResizer: false,
  compressionAdvisor: false,
}

function fileOf(name, size, type = '', text = '<svg></svg>') {
  return { name, size, type, lastModified: 1, text: async () => text }
}

function harness(overrides = {}) {
  const pixels = new Uint8ClampedArray(16)
  const image = { width: 2, height: 2, closed: false, close() { this.closed = true } }
  const ctx = {
    imageSmoothingEnabled: false,
    imageSmoothingQuality: '',
    fillStyle: '',
    fills: 0,
    draws: 0,
    fillRect() { this.fills += 1 },
    drawImage() { this.draws += 1 },
    getImageData() { return { data: pixels, width: 2, height: 2 } },
  }
  const contexts = []
  const wasmCalls = []
  const pngCalls = []
  const reports = []
  const codecs = {
    quantizePng: async (...args) => { pngCalls.push(['quantize', ...args]); return new Uint8Array(16) },
    optimisePng: async (...args) => { pngCalls.push(['optimise', args[3]]); return new Blob([new Uint8Array(4)]) },
    encodePng: async (...args) => { pngCalls.push(['encode', args[1], args[2], args[3]]); return new Blob([new Uint8Array(6)]) },
  }
  const state = {
    features: { ...features },
    mode: 'smart',
    level: 3,
    target: 'jpg',
    background: '#ffffff',
    quality: 85,
    pngEncoder: 'pngcrush',
    extreme: false,
    pngColors: 128,
    pngDither: 0.5,
    jpegCustom: { progressive: true, optimize: true, trellis: true, trellisLoops: 3 },
    webpCustom: { method: 4, lossless: false, sharpYuv: false },
    avifCustom: { quality: 40, speed: 6 },
    sizeMode: 'original',
  }
  Object.assign(state, overrides.state || {})
  const io = {
    features: state.features,
    paintFrame: async () => {},
    readBitmap: async () => image,
    createCanvas() {
      return {
        width: 0,
        height: 0,
        getContext(type, options) {
          contexts.push({ type, options })
          return ctx
        },
      }
    },
    paletteError: async () => 9,
    decodeEncoded: async () => new Uint8Array(16),
    canvasBlob: async (...args) => { pngCalls.push(['canvas', args[1], args[2]]); return new Blob(['canvas']) },
    wasmBlob: async (name, imageData, options, type) => {
      wasmCalls.push({ name, options, type, width: imageData.width, height: imageData.height })
      return new Blob([new Uint8Array(overrides.encodedBytes ?? 8)])
    },
    pngCodecPromise: Promise.resolve(codecs),
    pngcrushPromise: Promise.resolve(async (blob, brute) => {
      pngCalls.push(['crush', blob, brute])
      return new Blob([new Uint8Array(3)])
    }),
    optimizeSvg: (source) => ({ data: source }),
    coreAnalyze: async () => ({ textureComplexity: 1, edgeDensity: 1, colorEntropy: 1 }),
    corePlan: async () => ({ preferLossless: true, oxipngLevel: 3, colors: [4], dither: 1, fastLevel: 2, maxFinalists: 1 }),
    coreCompare: async () => ({ ssim: 1, mae: 0, edgeError: 0, blockMaeMax: 0, blockHotRatio: 0, alphaError: null, alphaEdgeError: 0 }),
    coreJpegPlan: async () => ({ qualities: [85] }),
    coreWebpPlan: async () => ({ qualities: [85] }),
    coreAvifPlan: async () => ({ qualities: [50] }),
    coreAdvise: async () => ({ format: 'jpeg', quality: 80 }),
    ...(overrides.io || {}),
  }
  const readSettings = () => ({
    targetOutputFor: () => state.target,
    mode: state.mode,
    level: state.level,
    jpgBackground: state.background,
    sizeMode: state.sizeMode,
    resizeOptions: { sizeMode: state.sizeMode, maxEdge: 1920, cropRatioW: 16, cropRatioH: 9, cropWidth: 1920, cropHeight: 1080 },
    quality: state.quality,
    keepGifOriginal: overrides.keepGifOriginal,
    pngColors: state.pngColors,
    pngDither: state.pngDither,
    pngEncoder: state.pngEncoder,
    extreme: state.extreme,
    jpegCustom: state.jpegCustom,
    webpCustom: state.webpCustom,
    avifCustom: state.avifCustom,
  })
  return {
    image,
    ctx,
    contexts,
    wasmCalls,
    pngCalls,
    reports,
    state,
    io,
    run(file, report = (label) => reports.push(label)) {
      return compressFile(file, report, readSettings, io)
    },
  }
}

test('smart JPEG uses the search encode and fills transparency', async () => {
  const env = harness()
  const output = await env.run(fileOf('photo.jpg', 100, 'image/jpeg'))
  assert.equal(output.size, 8)
  assert.equal(env.wasmCalls[0].type, 'image/jpeg')
  assert.equal(env.ctx.fills, 1)
  assert.equal(env.ctx.fillStyle, '#ffffff')
  assert.equal(env.ctx.draws, 1)
  assert.equal(env.image.closed, true)
  assert.deepEqual(env.contexts[0].options, { alpha: true, colorSpace: 'srgb' })
  assert.equal(env.wasmCalls.length, 1)
  assert.equal(env.wasmCalls[0].name, 'mozjpeg')
  assert.deepEqual(env.wasmCalls[0].options, jpegOptionsForMode('smart', 85))
  assert.equal(env.reports.includes('正在编码 JPEG 质量 85'), true)
  assert.equal(env.pngCalls.length, 0)
})

test('a failed JPEG search falls back to fixed settings and keeps the notice', async () => {
  const env = harness({
    io: { coreJpegPlan: async () => { throw new Error('wasm') } },
  })
  const output = await env.run(fileOf('photo.jpg', 100, 'image/jpeg'))
  assert.equal(output.qingyaNotice, '智能压缩不可用，已改用固定参数')
  assert.deepEqual(env.wasmCalls[0].options, jpegOptionsForMode('smart', 85))
})

test('custom JPEG skips the search and reads the panel', async () => {
  let planned = false
  const env = harness({
    state: { mode: 'custom', quality: 80, background: '#112233' },
    io: { coreJpegPlan: async () => { planned = true; return { qualities: [85] } } },
  })
  await env.run(fileOf('photo.jpg', 100, 'image/jpeg'))
  assert.equal(planned, false)
  assert.equal(env.ctx.fillStyle, '#112233')
  assert.deepEqual(env.wasmCalls[0].options, jpegOptionsForMode('custom', 80, env.state.jpegCustom))
})

test('a JPEG that did not shrink is replaced by the original file', async () => {
  const source = fileOf('photo.jpg', 4, 'image/jpeg')
  const env = harness()
  const output = await env.run(source)
  assert.equal(output, source)
})

test('a larger HEIC re-encode is kept because the container is not JPEG', async () => {
  const source = fileOf('photo.heic', 4, 'image/heic')
  const env = harness()
  const output = await env.run(source)
  assert.equal(output.size, 8)
  assert.notEqual(output, source)
})

test('smart WebP and fixed AVIF call the matching encoder', async () => {
  const webp = harness({ state: { target: 'webp' } })
  await webp.run(fileOf('a.webp', 100, 'image/webp'))
  assert.equal(webp.wasmCalls[0].name, 'webp')
  assert.deepEqual(webp.wasmCalls[0].options, webpOptionsForMode('smart', 85, {}, 5))
  assert.equal(webp.reports.includes('正在编码 WebP 质量 85'), true)

  const avif = harness({ state: { target: 'avif', mode: 'custom', avifCustom: { quality: 40, speed: 4 } } })
  await avif.run(fileOf('a.avif', 100, 'image/avif'))
  assert.equal(avif.wasmCalls.length, 1)
  assert.deepEqual(avif.wasmCalls[0].options, avifOptionsForMode('custom', 50, { quality: 40, speed: 4 }))
})

test('PNG smart photo palette is tried before lossless fallback', async () => {
  const env = harness({
    state: { target: 'png' },
    io: {
      corePlan: async () => ({ preferLossless: false, oxipngLevel: 2, colors: [256, 128, 64], dither: 1, fastLevel: 1, maxFinalists: 2 }),
      coreCompare: async () => ({ ssim: 0.9, mae: 9, edgeError: 20, blockMaeMax: 20, blockHotRatio: 0.4, alphaError: null, alphaEdgeError: 0 }),
    },
  })
  const output = await env.run(fileOf('a.png', 100, 'image/png'))
  assert.equal(output.size, 4)
  assert.equal(env.pngCalls.some((call) => call[0] === 'quantize'), true)
  assert.equal(env.reports.includes('正在无损压缩 PNG'), true)
})

test('an accepted photo palette is kept for a photographic PNG', async () => {
  const photoBytes = new Blob([new Uint8Array(18)])
  const env = harness({
    state: { target: 'png' },
    io: {
      pngCodecPromise: Promise.resolve({
        quantizePng: async () => new Uint8Array(16),
        optimisePng: async () => photoBytes,
        encodePng: async () => { throw new Error('encode should not run') },
      }),
    },
  })
  const output = await env.run(fileOf('a.png', 100, 'image/png'))
  assert.equal(output, photoBytes)
  assert.equal(env.reports.includes('正在无损压缩 PNG'), false)
})

test('a near-original smart PNG can still take a smaller 128-color encode', async () => {
  const env = harness({
    state: { target: 'png' },
    io: {
      corePlan: async () => ({ preferLossless: true, oxipngLevel: 2, colors: [256], dither: 1, fastLevel: 1, maxFinalists: 1 }),
      coreCompare: async () => ({ ssim: 0.99, mae: 1, edgeError: 2, blockMaeMax: 1, blockHotRatio: 0, alphaError: null, alphaEdgeError: 0 }),
      pngCodecPromise: Promise.resolve({
        quantizePng: async () => new Uint8Array(16),
        optimisePng: async () => new Blob([new Uint8Array(96)]),
        encodePng: async (_image, colors) => {
          env.pngCalls.push(['encode', colors])
          const size = colors === 128 ? 80 : colors === 192 ? 90 : 95
          return new Blob([new Uint8Array(size)])
        },
      }),
    },
  })
  const output = await env.run(fileOf('a.png', 100, 'image/png'))
  assert.deepEqual(env.pngCalls.filter((call) => call[0] === 'encode').map((call) => call[1]), [256, 192, 128])
  assert.equal(output.size, 80)
})

test('a 128-color retry can still win after 192 colors already shrank the file', async () => {
  const env = harness({
    state: { target: 'png' },
    io: {
      corePlan: async () => ({ preferLossless: true, oxipngLevel: 2, colors: [256], dither: 1, fastLevel: 1, maxFinalists: 1 }),
      coreCompare: async () => ({ ssim: 0.99, mae: 1, edgeError: 2, blockMaeMax: 1, blockHotRatio: 0, alphaError: null, alphaEdgeError: 0 }),
      pngCodecPromise: Promise.resolve({
        quantizePng: async () => new Uint8Array(16),
        optimisePng: async () => new Blob([new Uint8Array(96)]),
        encodePng: async (_image, colors) => {
          env.pngCalls.push(['encode', colors])
          const size = colors === 128 ? 82 : colors === 192 ? 86 : 95
          return new Blob([new Uint8Array(size)])
        },
      }),
    },
  })
  const output = await env.run(fileOf('a.png', 100, 'image/png'))
  assert.equal(output.size, 82)
})

test('a smaller smart PNG retry is ignored when faint strokes collapse', async () => {
  const pixels = new Uint8ClampedArray(120 * 4)
  for (let index = 0; index < pixels.length; index += 4) {
    pixels[index] = 24
    pixels[index + 1] = 24
    pixels[index + 2] = 24
    pixels[index + 3] = 255
  }
  const collapsed = new Uint8ClampedArray(pixels.length)
  for (let index = 3; index < collapsed.length; index += 4) collapsed[index] = 255
  const env = harness({
    state: { target: 'png' },
    io: {
      corePlan: async () => ({ preferLossless: true, oxipngLevel: 2, colors: [256], dither: 1, fastLevel: 1, maxFinalists: 1 }),
      coreCompare: async () => ({ ssim: 0.99, mae: 1, edgeError: 2, blockMaeMax: 1, blockHotRatio: 0, alphaError: null, alphaEdgeError: 0 }),
      decodeEncoded: async () => collapsed,
      pngCodecPromise: Promise.resolve({
        quantizePng: async () => new Uint8Array(16),
        optimisePng: async () => new Blob([new Uint8Array(96)]),
        encodePng: async (_image, colors) => {
          env.pngCalls.push(['encode', colors])
          const size = colors === 128 ? 80 : colors === 192 ? 84 : 95
          return new Blob([new Uint8Array(size)])
        },
      }),
    },
  })
  env.ctx.getImageData = () => ({ data: pixels, width: 120, height: 1 })
  const output = await env.run(fileOf('a.png', 100, 'image/png'))
  assert.equal(output.size, 95)
})

test('an accepted PNG smart result is not overwritten by a canvas export', async () => {
  const smartBytes = new Blob([new Uint8Array(12)])
  const env = harness({
    state: { target: 'png' },
    io: {
      corePlan: async () => ({ preferLossless: false, oxipngLevel: 2, colors: [16], dither: 1, fastLevel: 1, maxFinalists: 1 }),
      coreCompare: async () => ({ ssim: 0.99, mae: 1, edgeError: 2, blockMaeMax: 1, blockHotRatio: 0, alphaError: null, alphaEdgeError: 0 }),
      pngCodecPromise: Promise.resolve({
        quantizePng: async () => new Uint8Array(16),
        optimisePng: async () => smartBytes,
        encodePng: async () => { throw new Error('encode should not run') },
      }),
    },
  })
  const output = await env.run(fileOf('a.png', 100, 'image/png'))
  assert.equal(output, smartBytes)
  assert.equal(env.pngCalls.some((call) => call[0] === 'canvas'), false)
})

test('a PNG timeout or cancellation does not continue with another encode', async () => {
  const timedOut = harness({
    state: { target: 'png' },
    io: {
      corePlan: async () => ({ preferLossless: false, oxipngLevel: 2, colors: [16], dither: 1, fastLevel: 1, maxFinalists: 1 }),
      pngCodecPromise: Promise.resolve({
        quantizePng: async () => { throw new Error('PNG 处理超时') },
        optimisePng: async () => { throw new Error('optimise should not run') },
        encodePng: async () => { throw new Error('encode should not run') },
      }),
    },
  })
  await assert.rejects(timedOut.run(fileOf('a.png', 100, 'image/png')), /PNG 处理超时/)

  const cancelled = harness({
    state: { target: 'png' },
    io: { coreAnalyze: async () => { throw new DOMException('已取消', 'AbortError') } },
  })
  await assert.rejects(cancelled.run(fileOf('a.png', 100, 'image/png')), (error) => error.name === 'AbortError')
  assert.equal(cancelled.pngCalls.length, 0)
})

test('a JPEG encode timeout is not replaced by the fixed fallback', async () => {
  let calls = 0
  const env = harness({
    io: {
      wasmBlob: async () => {
        calls += 1
        if (calls === 1) throw new Error('编码超时')
        return new Blob([new Uint8Array(8)])
      },
    },
  })
  await assert.rejects(env.run(fileOf('photo.jpg', 100, 'image/jpeg')), /编码超时/)
  assert.equal(calls, 1)
})

test('a PNG smart failure still probes palettes and records the notice', async () => {
  const env = harness({
    state: { target: 'png' },
    io: { corePlan: async () => { throw new Error('plan') }, paletteError: async () => 1 },
  })
  const output = await env.run(fileOf('a.png', 100, 'image/png'))
  assert.equal(output.qingyaNotice, '智能压缩不可用，已改用固定参数')
  assert.deepEqual(env.pngCalls.filter((call) => call[0] === 'encode').map((call) => call[1]), [64, 16, 4])
  assert.equal(env.pngCalls.some((call) => call[0] === 'optimise'), true)
  assert.equal(output.size, 4)
})

test('custom PNGCrush keeps the original input and swallows a timeout', async () => {
  const source = fileOf('a.png', 20, 'image/png')
  const crushed = harness({ state: { target: 'png', mode: 'custom', extreme: true } })
  const smaller = await crushed.run(source)
  assert.equal(smaller.size, 3)
  assert.equal(crushed.pngCalls[0][0], 'crush')
  assert.equal(crushed.pngCalls[0][1], source)
  assert.equal(crushed.pngCalls[0][2], true)

  const timedOut = harness({
    state: { target: 'png', mode: 'custom' },
    io: { pngcrushPromise: Promise.resolve(async () => { throw new Error('PNGCrush 处理超时') }) },
  })
  assert.equal(await timedOut.run(source), source)

  const failed = harness({
    state: { target: 'png', mode: 'custom' },
    io: { pngcrushPromise: Promise.resolve(async () => { throw new Error('PNGCrush 处理失败') }) },
  })
  await assert.rejects(failed.run(source), /PNGCrush 处理失败/)
})

test('level 5 JPEG uses the extreme quality preset', async () => {
  const env = harness({ state: { mode: 'level', level: 5 } })
  await env.run(fileOf('photo.jpg', 100, 'image/jpeg'))
  assert.equal(env.wasmCalls[0].options.quality, 54)
  assert.deepEqual(env.wasmCalls.map((call) => call.options.quality), [54, 68, 78, 86, 92])
})

test('a higher JPEG level keeps the smaller result from the level below', async () => {
  const env = harness({ state: { mode: 'level', level: 4, target: 'jpg' } })
  env.io.wasmBlob = async (name, imageData, options, type) => {
    env.wasmCalls.push({ name, options, type, width: imageData.width, height: imageData.height })
    const size = options.quality === 68 ? 12 : options.quality === 78 ? 9 : 14
    return new Blob([new Uint8Array(size)])
  }
  const output = await env.run(fileOf('dalihua.gif', 100, 'image/gif'))
  assert.equal(output.size, 9)
})

test('level PNG keeps the smaller of lossless and a passing palette', async () => {
  const env = harness({
    state: { target: 'png', mode: 'level', level: 3 },
    io: {
      coreCompare: async () => ({ mae: 1, edgeError: 2, alphaError: null, alphaEdgeError: 0 }),
    },
  })
  env.io.pngCodecPromise = Promise.resolve({
    quantizePng: async () => new Uint8Array(16),
    optimisePng: async () => {
      env.pngCalls.push(['optimise', 2])
      return new Blob([new Uint8Array(4)])
    },
    encodePng: async (_image, colors) => {
      env.pngCalls.push(['encode', colors])
      return new Blob([new Uint8Array(colors === 192 ? 9 : 7)])
    },
  })
  const output = await env.run(fileOf('a.png', 100, 'image/png'))
  assert.deepEqual(env.pngCalls.filter((call) => call[0] === 'encode').map((call) => call[1]), [192, 128, 64, 32, 16, 8, 4, 256, 192, 128])
  assert.equal(env.pngCalls.some((call) => call[0] === 'optimise'), true)
  assert.equal(output.size, 4)
})

test('a higher PNG level keeps the smaller result from the level below', async () => {
  const env = harness({
    state: { target: 'png', mode: 'level', level: 3 },
    io: {
      coreCompare: async () => ({ mae: 1, edgeError: 2, alphaError: null, alphaEdgeError: 0, ssim: 0.99 }),
    },
  })
  env.io.pngCodecPromise = Promise.resolve({
    quantizePng: async () => new Uint8Array(16),
    optimisePng: async () => new Blob([new Uint8Array(20)]),
    encodePng: async (_image, _colors, dither) => new Blob([new Uint8Array(dither === 0.85 ? 8 : 12)]),
  })
  const output = await env.run(fileOf('a.png', 100, 'image/png'))
  assert.equal(output.size, 8)
})

test('custom palette PNG passes the panel colors through', async () => {
  const env = harness({ state: { target: 'png', mode: 'custom', pngEncoder: 'oxipng', pngColors: 32, pngDither: 0.2, extreme: true } })
  await env.run(fileOf('a.png', 20, 'image/png'))
  assert.deepEqual(env.pngCalls, [['canvas', 'image/png', undefined], ['encode', 32, 0.2, true]])
})

test('SVG optimization returns the smaller blob and refuses other inputs', async () => {
  const env = harness({
    state: { target: 'svg' },
    io: { optimizeSvg: () => ({ data: '<svg/>' }) },
  })
  const output = await env.run(fileOf('icon.svg', 100, 'image/svg+xml', '<svg></svg>'))
  assert.equal(output.type, 'image/svg+xml')
  assert.equal(await output.text(), '<svg/>')

  const larger = harness({
    state: { target: 'svg' },
    io: { optimizeSvg: () => ({ data: '<svg>bigger</svg>' }) },
  })
  const source = fileOf('icon.svg', 2, 'image/svg+xml')
  assert.equal(await larger.run(source), source)

  await assert.rejects(harness({ state: { target: 'svg' } }).run(fileOf('a.png', 10, 'image/png')), /SVG 输出仅支持 SVG 输入/)
  await assert.rejects(
    harness({ state: { target: 'svg' } }).run(fileOf('big.svg', MAX_SVG_BYTES + 1, 'image/svg+xml')),
    /已跳过优化/,
  )
})

test('keeping an animated GIF returns the original container and does not encode', async () => {
  const source = fileOf('motion.gif', 20, 'image/gif')
  source.slice = () => new Blob(['GIF89a-kept'], { type: 'image/gif' })
  const env = harness({ keepGifOriginal: () => true })
  const output = await env.run(source)
  assert.equal(output.type, 'image/gif')
  assert.equal(output.qingyaNotice, '已保留原 GIF 动图')
  assert.equal(await output.text(), 'GIF89a-kept')
  assert.equal(env.ctx.draws, 0)
  assert.equal(env.wasmCalls.length, 0)
})

test('advice is copied onto the bytes that are returned', async () => {
  const env = harness({ state: { features: { ...features, compressionAdvisor: true } } })
  const output = await env.run(fileOf('photo.jpg', 100, 'image/jpeg'))
  assert.deepEqual(output.qingyaAdvice, { format: 'jpeg', quality: 80 })

  const broken = harness({
    state: { features: { ...features, compressionAdvisor: true } },
    io: { coreAdvise: async () => { throw new Error('advice') } },
  })
  const still = await broken.run(fileOf('photo.jpg', 100, 'image/jpeg'))
  assert.equal(still.qingyaAdvice, undefined)
  assert.equal(still.size, 8)
})
