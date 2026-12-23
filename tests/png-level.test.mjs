import assert from 'node:assert/strict'
import test from 'node:test'
import { LEVEL_PNG, levelPngAccepts, levelStrokeKeeps, searchLevelPng } from '../src/compress/png-level.mjs'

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
  assert.equal(levelPngAccepts('balanced', metrics({ mae: 1.45, edgeError: 0, ssim: 0.984 }), 4, 0.09), true)
  assert.equal(levelPngAccepts('balanced', metrics({ mae: 1.32, edgeError: 0, ssim: 0.99 }), 4, 0.13), false)
  assert.equal(levelPngAccepts('balanced', metrics({ mae: 2.17, edgeError: 0, ssim: 0.962 }), 8, 0.09), false)
  assert.equal(levelPngAccepts('extreme', metrics({ mae: 1.39, edgeError: 6, ssim: 0.976 }), 4, 0.09), false)
  assert.equal(levelPngAccepts('extreme', metrics({ mae: 1.41, edgeError: 0, ssim: 0.976 }), 8, 0.09), false)
  assert.equal(levelPngAccepts('balanced', metrics({ mae: 1.45, edgeError: 0, ssim: 0.984 }), 4), false)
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
  assert.deepEqual(encoded, [192, 128, 64, 32, 16, 8, 4])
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

test('clear and balanced levels reject a palette that outlines nearly invisible marks', async () => {
  const width = 200
  const height = 100
  const pixels = new Uint8ClampedArray(width * height * 4)
  const outlined = new Uint8ClampedArray(pixels.length)
  for (let stroke = 0; stroke < 12; stroke += 1) {
    const originX = 8 + stroke * 14
    for (let y = 20; y < 32; y += 1) {
      for (let x = originX; x < originX + 4; x += 1) {
        const index = (y * width + x) * 4
        pixels[index + 3] = 24
        outlined[index] = 20
        outlined[index + 1] = 73
        outlined[index + 2] = 115
        outlined[index + 3] = 24
      }
    }
  }
  assert.equal(levelStrokeKeeps(pixels, outlined, width), false)

  const result = await searchLevelPng({
    pixels,
    width,
    height,
    profile: LEVEL_PNG[2],
    optimise: async () => new Blob([new Uint8Array(30)]),
    encode: async () => new Blob([new Uint8Array(12)]),
    decode: async () => outlined,
    compare: async () => metrics({ mae: 1.2, edgeError: 3 }),
  })
  assert.equal(result.output.size, 30)
  assert.equal(result.attempts.filter((item) => item.colors > 0).every((item) => item.accepted === false), true)
})

test('a faint colored fringe can stay faint without failing the clear-level stroke check', () => {
  const pixels = new Uint8ClampedArray(200 * 4)
  const shifted = new Uint8ClampedArray(pixels.length)
  for (let index = 0; index < pixels.length; index += 4) {
    pixels[index + 3] = 6
    shifted[index] = 142
    shifted[index + 1] = 66
    shifted[index + 2] = 27
    shifted[index + 3] = 8
  }
  assert.equal(levelStrokeKeeps(pixels, shifted, 20), true)
})

test('a light fringe and a compact shadow can shift hue without failing the stroke check', () => {
  const fringe = new Uint8ClampedArray(200 * 4)
  const tinted = new Uint8ClampedArray(fringe.length)
  for (let index = 0; index < fringe.length; index += 4) {
    fringe[index] = 243
    fringe[index + 1] = 243
    fringe[index + 2] = 243
    fringe[index + 3] = 2
    tinted[index] = 255
    tinted[index + 1] = 191
    tinted[index + 2] = 170
    tinted[index + 3] = 12
  }
  assert.equal(levelStrokeKeeps(fringe, tinted, 20), true)

  const shadow = new Uint8ClampedArray(20 * 16 * 4)
  const warmed = new Uint8ClampedArray(shadow.length)
  for (let y = 2; y < 14; y += 1) {
    for (let x = 2; x < 18; x += 1) {
      const index = (y * 20 + x) * 4
      shadow[index + 3] = 28
      warmed[index] = 130
      warmed[index + 1] = 53
      warmed[index + 2] = 22
      warmed[index + 3] = 33
    }
  }
  assert.equal(levelStrokeKeeps(shadow, warmed, 20), true)
})

test('opaque shading can darken without failing the clear-level stroke check', async () => {
  const pixels = new Uint8ClampedArray(200 * 4)
  const shifted = new Uint8ClampedArray(pixels.length)
  for (let index = 0; index < pixels.length; index += 4) {
    pixels[index] = 24
    pixels[index + 1] = 24
    pixels[index + 2] = 24
    pixels[index + 3] = 255
    shifted[index] = 10
    shifted[index + 1] = 10
    shifted[index + 2] = 10
    shifted[index + 3] = 255
  }
  assert.equal(levelStrokeKeeps(pixels, shifted, 20), true)

  const result = await searchLevelPng({
    pixels,
    width: 20,
    height: 10,
    profile: LEVEL_PNG[2],
    optimise: async () => new Blob([new Uint8Array(30)]),
    encode: async (colors) => new Blob([new Uint8Array(colors === 128 ? 11 : 18)]),
    decode: async () => shifted,
    compare: async () => metrics({ mae: 1.2, edgeError: 3 }),
  })
  assert.equal(result.output.colors, 128)
  assert.equal(result.output.size, 11)
})
