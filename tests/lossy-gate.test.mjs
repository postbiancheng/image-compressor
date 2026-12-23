import assert from 'node:assert/strict'
import test from 'node:test'
import { searchWebpCandidates } from '../src/compress/webp-smart.mjs'

test('WebP rejects a lower quality that only the sampled compare accepts', async () => {
  const good = { ssim: 0.99, mae: 0.4, edgeError: 1 }
  const bad = { ssim: 0.9, mae: 8, edgeError: 20 }
  const result = await searchWebpCandidates({
    pixels: new Uint8Array(16),
    width: 2,
    height: 2,
    analyze: async () => ({ colorEntropy: 5 }),
    planFor: async () => ({ qualities: [75, 60] }),
    compare: async (_pixels, decoded, _width, _height, fast) => (fast ? decoded : bad),
    encode: async (quality) => ({ bytes: good, size: quality === 75 ? 1000 : 700 }),
    decode: async (bytes) => bytes,
  })
  assert.equal(result.output.quality, 75)
  assert.equal(result.attempts[1].accepted, false)
})
