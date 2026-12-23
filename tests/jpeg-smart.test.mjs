import assert from 'node:assert/strict'
import test from 'node:test'
import { jpegNearBaseline, preferJpeg, searchJpegCandidates } from '../src/compress/jpeg-smart.mjs'

const metrics = (edge, ssim = 0.99, mae = 1) => ({
  ssim, mae, edgeError: edge, p95Error: 8, p99Error: 16, blockMaeMax: 6, blockHotRatio: 0.02,
})

test('a candidate clearly worse than Q85 is rejected', () => {
  const baseline = metrics(6, 0.993, 1)
  assert.equal(jpegNearBaseline(metrics(6.4, 0.992, 1.1), baseline), true)
  assert.equal(jpegNearBaseline(metrics(8.2, 0.988, 1.5), baseline), false)
})

test('close file sizes prefer the higher SSIM', () => {
  const current = { size: 1000, encodeMs: 20, metrics: metrics(6, 0.99) }
  const next = { size: 990, encodeMs: 20, metrics: metrics(6, 0.985) }
  assert.equal(preferJpeg(current, next), current)
})

test('an encode failure is a technical fault', async () => {
  await assert.rejects(() => searchJpegCandidates({
    pixels: new Uint8Array(16),
    width: 2,
    height: 2,
    analyze: async () => ({ edgeDensity: 0.01, textureComplexity: 0.01, colorEntropy: 0.1 }),
    planFor: async () => ({ qualities: [85, 80] }),
    compare: async () => metrics(6),
    encode: async () => { throw new Error('mozjpeg failed') },
    decode: async () => new Uint8Array(16),
  }))
})

test('a passing prediction is kept and the rescue quality is not encoded', async () => {
  const encoded = []
  const result = await searchJpegCandidates({
    pixels: new Uint8Array(16),
    width: 2,
    height: 2,
    analyze: async () => ({}),
    planFor: async () => ({ qualities: [85, 80, 82] }),
    compare: async (_pixels, decoded) => decoded,
    encode: async (quality) => {
      encoded.push(quality)
      return { size: quality === 85 ? 1000 : 800, bytes: metrics(6.4, 0.992, 1.1) }
    },
    decode: async (bytes) => bytes,
  })
  assert.deepEqual(encoded, [85, 80])
  assert.equal(result.output.quality, 80)
})

test('a missed Q80 prediction may try Q82 once', async () => {
  const encoded = []
  const result = await searchJpegCandidates({
    pixels: new Uint8Array(16),
    width: 2,
    height: 2,
    analyze: async () => ({}),
    planFor: async () => ({ qualities: [85, 80, 82] }),
    compare: async (_pixels, decoded) => decoded,
    encode: async (quality) => {
      encoded.push(quality)
      const good = quality === 82 || quality === 85
      return { size: quality === 85 ? 1000 : 850, bytes: good ? metrics(6.2, 0.992, 1.05) : metrics(10, 0.97, 2) }
    },
    decode: async (bytes) => bytes,
  })
  assert.deepEqual(encoded, [85, 80, 82])
  assert.equal(result.encodeCount, 3)
  assert.equal(result.output.quality, 82)
})

test('a prediction that saves under two percent stops at Q85', async () => {
  const encoded = []
  const result = await searchJpegCandidates({
    pixels: new Uint8Array(16),
    width: 2,
    height: 2,
    analyze: async () => ({}),
    planFor: async () => ({ qualities: [85, 80, 82] }),
    compare: async (_pixels, decoded) => decoded,
    encode: async (quality) => {
      encoded.push(quality)
      return { size: quality === 85 ? 1000 : 990, bytes: metrics(6.2, 0.992, 1.05) }
    },
    decode: async (bytes) => bytes,
  })
  assert.deepEqual(encoded, [85, 80])
  assert.equal(result.output.quality, 85)
})

test('a fast-only pass is rejected when the full compare fails', async () => {
  const good = { ssim: 0.99, mae: 0.4, edgeError: 1, p95Error: 1, p99Error: 2, blockMaeMax: 1, blockHotRatio: 0 }
  const bad = { ssim: 0.9, mae: 8, edgeError: 20, p95Error: 30, p99Error: 40, blockMaeMax: 20, blockHotRatio: 0.2 }
  const result = await searchJpegCandidates({
    pixels: new Uint8Array(16),
    width: 2,
    height: 2,
    analyze: async () => ({ colorEntropy: 5 }),
    planFor: async () => ({ qualities: [85, 80] }),
    compare: async (_pixels, decoded, _width, _height, fast) => (fast ? decoded : bad),
    encode: async (quality) => ({ bytes: good, size: quality === 85 ? 1000 : 700 }),
    decode: async (bytes) => bytes,
  })
  assert.equal(result.output.quality, 85)
  assert.deepEqual(result.attempts.map((item) => item.accepted), [true, false])
})

test('smart search can probe one step below a passing prediction', async () => {
  const encoded = []
  const result = await searchJpegCandidates({
    pixels: new Uint8Array(16),
    width: 2,
    height: 2,
    probeLower: true,
    analyze: async () => ({}),
    planFor: async () => ({ qualities: [85, 80, 82] }),
    compare: async (_pixels, decoded) => decoded,
    encode: async (quality) => {
      encoded.push(quality)
      return { size: quality === 85 ? 1000 : quality === 80 ? 800 : 700, bytes: metrics(6.3, 0.992, 1.05) }
    },
    decode: async (bytes) => bytes,
  })
  assert.deepEqual(encoded, [85, 80, 75])
  assert.equal(result.output.quality, 75)
})

test('Q85 stays selected when the lower quality fails the gate, and encodes stop at three', async () => {
  const encoded = []
  const result = await searchJpegCandidates({
    pixels: new Uint8Array(16),
    width: 2,
    height: 2,
    analyze: async () => ({}),
    planFor: async () => ({ qualities: [85, 80, 78, 75] }),
    compare: async (_pixels, decoded) => decoded,
    encode: async (quality) => {
      encoded.push(quality)
      return { size: quality === 85 ? 1000 : 700, bytes: new Uint8Array([quality]) }
    },
    decode: async (bytes) => (bytes[0] === 85 ? metrics(6, 0.993, 1) : metrics(10, 0.97, 2)),
  })
  assert.deepEqual(encoded, [85, 80])
  assert.equal(result.encodeCount, 2)
  assert.equal(result.output.quality, 85)
  assert.ok(result.encodeCount <= 3)
})
