import assert from 'node:assert/strict'
import test from 'node:test'
import { avifNearBaseline, searchAvifCandidates } from '../src/compress/avif-smart.mjs'
import { scaleSteps } from '../src/compress/resize-smart.mjs'
import { searchWebpCandidates, webpNearBaseline } from '../src/compress/webp-smart.mjs'
import { attachAdvice, suggestAdvice } from '../src/compress/advice-smart.mjs'

const metrics = (edge, ssim = 0.99, mae = 1) => ({
  ssim, mae, edgeError: edge, blockMaeMax: 4, blockHotRatio: 0.01,
})

test('webp quality 75 on a text-like gap is rejected', () => {
  const baseline = metrics(6, 0.995, 1)
  assert.equal(webpNearBaseline(metrics(6.7, 0.993, 1.1), baseline), true)
  assert.equal(webpNearBaseline(metrics(8, 0.99, 1.4), baseline), false)
})

test('avif quality far from 50 is rejected', () => {
  const baseline = metrics(6, 0.99, 1)
  assert.equal(avifNearBaseline(metrics(7.2, 0.988, 1.2), baseline), true)
  assert.equal(avifNearBaseline(metrics(8.2, 0.98, 1.5), baseline), false)
})

test('a webp encode failure is a technical fault', async () => {
  await assert.rejects(() => searchWebpCandidates({
    pixels: new Uint8Array(16),
    width: 2,
    height: 2,
    analyze: async () => ({}),
    planFor: async () => ({ qualities: [85, 80] }),
    compare: async () => metrics(6),
    encode: async () => { throw new Error('webp failed') },
    decode: async () => new Uint8Array(16),
  }))
})

test('a passing webp prediction does not encode the rescue quality', async () => {
  const encoded = []
  const result = await searchWebpCandidates({
    pixels: new Uint8Array(16),
    width: 2,
    height: 2,
    analyze: async () => ({}),
    planFor: async () => ({ qualities: [85, 75, 80] }),
    compare: async (_pixels, decoded) => decoded,
    encode: async (quality) => {
      encoded.push(quality)
      return { size: quality === 85 ? 1000 : 700, bytes: metrics(6.2, 0.994, 1.05) }
    },
    decode: async (bytes) => bytes,
  })
  assert.deepEqual(encoded, [85, 75])
  assert.equal(result.output.quality, 75)
  assert.ok(result.encodeCount <= 3)
})

test('avif stays at 50 when 40 misses the gate', async () => {
  const encoded = []
  const result = await searchAvifCandidates({
    pixels: new Uint8Array(16),
    width: 2,
    height: 2,
    analyze: async () => ({}),
    planFor: async () => ({ qualities: [50, 40] }),
    compare: async (_pixels, decoded) => decoded,
    encode: async (quality) => {
      encoded.push(quality)
      return { size: quality === 50 ? 1000 : 700, bytes: quality === 50 ? metrics(6, 0.99, 1) : metrics(9, 0.97, 2) }
    },
    decode: async (bytes) => bytes,
  })
  assert.deepEqual(encoded, [50, 40])
  assert.equal(result.output.quality, 50)
})

test('stepwise resize ends at the requested size', () => {
  assert.deepEqual(scaleSteps(2000, 1000, 1600, 800), [{ width: 1600, height: 800 }])
  const steps = scaleSteps(4000, 2000, 500, 250)
  assert.deepEqual(steps[steps.length - 1], { width: 500, height: 250 })
  assert.ok(steps.length > 1)
  assert.ok(steps.every((step) => step.width >= 500 && step.height >= 250))
})

test('advice does not change the encoded bytes', async () => {
  const bytes = new Uint8Array([1, 2, 3])
  const before = bytes.slice()
  const advice = suggestAdvice({ edgeDensity: 0.08, textureComplexity: 0.02, colorEntropy: 0.1 })
  assert.equal(advice.format, 'png')
  assert.deepEqual(bytes, before)
  assert.deepEqual(
    suggestAdvice({ edgeDensity: 0.05, textureComplexity: 0.02, colorEntropy: 0.1, imageType: 'SCREENSHOT' }),
    suggestAdvice({ edgeDensity: 0.05, textureComplexity: 0.02, colorEntropy: 0.1, imageType: 'PHOTO' }),
  )
  let calls = 0
  const encoded = { size: 3, bytes }
  const skipped = await attachAdvice(false, encoded, async () => {
    calls += 1
    return { format: 'jpeg', quality: 80 }
  })
  assert.equal(calls, 0)
  assert.equal(skipped.qingyaAdvice, undefined)
  assert.deepEqual(skipped.bytes, before)
  const attached = await attachAdvice(true, encoded, async () => ({ format: 'jpeg', quality: 80 }))
  assert.deepEqual(attached.bytes, before)
  assert.deepEqual(attached.qingyaAdvice, { format: 'jpeg', quality: 80 })
})
