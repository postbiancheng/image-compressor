import assert from 'node:assert/strict'
import test from 'node:test'
import { faintStrokeKeeps, highColorAccepts, photoAccepts, preferCandidate, qualityAccepts, searchPhotoPalette, searchPngCandidates, shouldSkipHigherColor } from '../src/compress/png-smart.mjs'

const metrics = (overrides) => ({
  mae: 1,
  edgeError: 4,
  alphaError: null,
  alphaEdgeError: 0,
  ssim: 0.99,
  blockHotRatio: 0,
  ...overrides,
})

test('a higher palette is skipped only after a small one passes', () => {
  const passes = [{ colors: 6, accepted: true, alphaEdge: 0 }]
  assert.equal(shouldSkipHigherColor(16, passes), true)
  assert.equal(shouldSkipHigherColor(8, passes), true)
  assert.equal(shouldSkipHigherColor(4, passes), false)
  assert.equal(shouldSkipHigherColor(16, [{ colors: 8, accepted: true }]), false)
  const mid = [{ colors: 32, accepted: true, alphaEdge: 2 }]
  assert.equal(shouldSkipHigherColor(48, mid), false)
  const fringe = [{ colors: 24, accepted: true, alphaEdge: 7.2 }]
  assert.equal(shouldSkipHigherColor(32, fringe), false)
})

test('near-equal files prefer lower edge, then SSIM, then hot blocks, then time', () => {
  const current = { size: 1000, metrics: metrics({ edgeError: 5, ssim: 0.99, blockHotRatio: 0.2 }), encodeMs: 10 }
  assert.equal(preferCandidate(current, { size: 900, metrics: metrics({}), encodeMs: 10 }).size, 900)
  assert.equal(preferCandidate(current, { size: 1010, metrics: metrics({ edgeError: 4 }), encodeMs: 10 }).metrics.edgeError, 4)
  assert.equal(preferCandidate(current, { size: 1010, metrics: metrics({ edgeError: 5, ssim: 0.999 }), encodeMs: 10 }).metrics.ssim, 0.999)
  assert.equal(preferCandidate(current, { size: 1010, metrics: metrics({ edgeError: 5, ssim: 0.99, blockHotRatio: 0.01 }), encodeMs: 10 }).metrics.blockHotRatio, 0.01)
  assert.equal(preferCandidate(current, { size: 1010, metrics: metrics({ edgeError: 5, ssim: 0.99, blockHotRatio: 0.2 }), encodeMs: 1 }).encodeMs, 1)
})

test('a failing quantizer is a technical fault, not a quality pass', async () => {
  await assert.rejects(() => searchPngCandidates({
    pixels: new Uint8Array(16),
    width: 2,
    height: 2,
    analyze: async () => ({ colorEntropy: 0.1, semiTransparentRatio: 0 }),
    planFor: async () => ({ colors: [8], dither: 1, fastLevel: 1, oxipngLevel: 2, maxFinalists: 2 }),
    compare: async () => metrics({}),
    quantize: async () => { throw new Error('quantize failed') },
    optimise: async () => ({ size: 1, bytes: new Uint8Array(1) }),
  }))
})

test('nothing that passes the gates is reported as accepted', async () => {
  let optimiseCalls = 0
  const result = await searchPngCandidates({
    pixels: new Uint8Array(16),
    width: 2,
    height: 2,
    analyze: async () => ({ colorEntropy: 0.1, semiTransparentRatio: 0 }),
    planFor: async () => ({ colors: [8, 4], dither: 1, fastLevel: 1, oxipngLevel: 2, maxFinalists: 2 }),
    compare: async () => metrics({ mae: 9, edgeError: 20 }),
    quantize: async () => new Uint8Array(16),
    optimise: async () => {
      optimiseCalls += 1
      return { size: 10, bytes: new Uint8Array(10) }
    },
  })
  assert.equal(result.output, null)
  assert.equal(result.qualityStatus, 'unqualified')
  assert.equal(optimiseCalls, 0)
})

test('a 256-color result near the accepted illustration is kept', async () => {
  const quantized = new Uint8Array(16)
  let optimised = null
  const result = await searchPngCandidates({
    pixels: new Uint8Array(16),
    width: 2,
    height: 2,
    analyze: async () => ({ colorEntropy: 0.5, semiTransparentRatio: 0 }),
    planFor: async () => ({ colors: [48, 64], dither: 1, fastLevel: 1, oxipngLevel: 2, maxFinalists: 2 }),
    compare: async () => metrics({ mae: 2.9, edgeError: 6 }),
    quantize: async () => quantized,
    optimise: async (data) => {
      optimised = data
      return { size: 20, bytes: data }
    },
  })
  assert.equal(qualityAccepts(result.output.metrics), false)
  assert.equal(highColorAccepts(result.output.metrics), true)
  assert.equal(optimised, quantized)
  assert.equal(result.output.colors, 256)
  assert.equal(result.output.accepted, true)
  assert.equal(result.qualityStatus, 'ok')
})

test('a photographic palette can pass the photo gate', async () => {
  assert.equal(photoAccepts(metrics({ mae: 6.5, edgeError: 10 })), true)
  assert.equal(photoAccepts(metrics({ mae: 7.4, edgeError: 10 })), false)
  assert.equal(photoAccepts(metrics({ mae: 4, edgeError: 7, alphaEdgeError: 12.4 })), true)
  assert.equal(photoAccepts(metrics({ mae: 4, edgeError: 7, alphaEdgeError: 14.2 })), false)
  const result = await searchPhotoPalette({
    pixels: new Uint8Array(16),
    width: 2,
    height: 2,
    quantize: async () => new Uint8Array(16),
    optimise: async (data) => ({ size: 12, bytes: data }),
    compare: async () => metrics({ mae: 4.1, edgeError: 9 }),
  })
  assert.equal(result.output.accepted, true)
  assert.equal(result.output.colors, 160)
})

test('preferLossless skips palette quantization', async () => {
  let quantizeCalls = 0
  const result = await searchPngCandidates({
    pixels: new Uint8Array(16),
    width: 2,
    height: 2,
    analyze: async () => ({ colorEntropy: 7, semiTransparentRatio: 0 }),
    planFor: async () => ({ colors: [256], dither: 0.5, fastLevel: 1, oxipngLevel: 2, maxFinalists: 2, preferLossless: true }),
    compare: async () => metrics({}),
    quantize: async () => {
      quantizeCalls += 1
      return new Uint8Array(16)
    },
    optimise: async () => ({ size: 10, bytes: new Uint8Array(10) }),
  })
  assert.equal(quantizeCalls, 0)
  assert.equal(result.output, null)
  assert.equal(result.qualityStatus, 'lossless')
  assert.equal(result.plan.preferLossless, true)
})

test('a palette retry is rejected when faint strokes fall toward black', () => {
  const source = new Uint8ClampedArray(120 * 4)
  const kept = new Uint8ClampedArray(120 * 4)
  const broken = new Uint8ClampedArray(120 * 4)
  for (let index = 0; index < source.length; index += 4) {
    source[index] = 24
    source[index + 1] = 24
    source[index + 2] = 24
    source[index + 3] = 255
    kept.set(source.subarray(index, index + 4), index)
    broken[index + 3] = 255
  }
  assert.equal(faintStrokeKeeps(source, kept), true)
  assert.equal(faintStrokeKeeps(source, broken), false)
  const few = broken.slice()
  for (let index = 0; index < 40 * 4; index += 4) few.set(source.subarray(index, index + 4), index)
  assert.equal(faintStrokeKeeps(source, few), true)
})
