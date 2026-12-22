import assert from 'node:assert/strict'
import test from 'node:test'
import { LEVEL_PNG, levelPngAccepts, searchLevelPng } from '../src/png-level.mjs'

const metrics = (overrides = {}) => ({
  mae: 1,
  edgeError: 4,
  alphaError: null,
  alphaEdgeError: 0,
  ...overrides,
})

test('level gates open gradually from strict to extreme', () => {
  assert.equal(levelPngAccepts('strict', metrics({ mae: 2.4 }), 256), true)
  assert.equal(levelPngAccepts('strict', metrics({ mae: 2.4 }), 128), false)
  assert.equal(levelPngAccepts('strict', metrics({ mae: 3.96, edgeError: 6.34, alphaError: 0.09, alphaEdgeError: 12.38 }), 256), true)
  assert.equal(levelPngAccepts('balanced', metrics({ mae: 2.8, edgeError: 11 }), 128), true)
  assert.equal(levelPngAccepts('balanced', metrics({ mae: 3.2 }), 16), false)
  assert.equal(levelPngAccepts('balanced', metrics({ mae: 5.39, edgeError: 8.17, alphaError: 0.12, alphaEdgeError: 16.62 }), 128), true)
  assert.equal(levelPngAccepts('strong', metrics({ mae: 4.6, edgeError: 15 }), 64), true)
  assert.equal(levelPngAccepts('extreme', metrics({ mae: 10.32, edgeError: 13.88, alphaError: 0.18, alphaEdgeError: 28.11 }), 32), true)
  assert.equal(levelPngAccepts('extreme', metrics({ mae: 2.8, edgeError: 0, alphaError: 3.06, alphaEdgeError: 0 }), 32), true)
  assert.equal(levelPngAccepts('extreme', metrics({ mae: 2.8, edgeError: 0, alphaError: 8.4, alphaEdgeError: 0 }), 32), false)
  assert.equal(levelPngAccepts('extreme', metrics({ mae: 1.6, edgeError: 4.35, alphaError: 0.03, alphaEdgeError: 43.73 }), 32), true)
  assert.equal(levelPngAccepts('extreme', metrics({ mae: 11.4 }), 32), false)
})

test('level search keeps the lossless file when palettes are larger or fail the gate', async () => {
  const encoded = []
  const result = await searchLevelPng({
    pixels: new Uint8Array(16),
    width: 2,
    height: 2,
    profile: LEVEL_PNG[3],
    optimise: async () => new Blob([new Uint8Array(8)]),
    encode: async (colors) => {
      encoded.push(colors)
      return new Blob([new Uint8Array(12)])
    },
    decode: async () => new Uint8Array(16),
    compare: async () => metrics({ mae: 9 }),
  })
  assert.deepEqual(encoded, [192, 128, 64, 32, 16])
  assert.equal(result.output.size, 8)
  assert.equal(result.attempts.every((item) => item.colors === 0 || item.accepted === false), true)
})

test('level search keeps a smaller palette that passes the gate', async () => {
  const result = await searchLevelPng({
    pixels: new Uint8Array(16),
    width: 2,
    height: 2,
    profile: LEVEL_PNG[3],
    optimise: async () => new Blob([new Uint8Array(20)]),
    encode: async (colors) => new Blob([new Uint8Array(colors === 16 ? 9 : 14)]),
    decode: async () => new Uint8Array(16),
    compare: async () => metrics({ mae: 1.5 }),
  })
  assert.equal(result.output.colors, 16)
  assert.equal(result.output.size, 9)
})
