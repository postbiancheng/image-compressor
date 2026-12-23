import assert from 'node:assert/strict'
import test from 'node:test'
import { COMPRESSION_LEVELS, normalizeLevel, normalizeMode, resolveCompressionProfile, usesCustomPanel, usesSmartSearch } from '../src/compress/compression-profile.mjs'

test('unknown modes fall back to smart compression', () => {
  assert.equal(normalizeMode('standard'), 'smart')
  assert.equal(normalizeMode('smart'), 'smart')
  assert.equal(normalizeMode('level'), 'level')
  assert.equal(normalizeMode('custom'), 'custom')
  assert.equal(usesSmartSearch('standard'), true)
  assert.equal(usesCustomPanel('custom'), true)
})

test('level presets get stronger as the number rises', () => {
  assert.equal(COMPRESSION_LEVELS.length, 5)
  assert.equal(normalizeLevel(0), 3)
  const one = resolveCompressionProfile({ mode: 'level', level: 1 })
  const five = resolveCompressionProfile({ mode: 'level', level: 5 })
  assert.equal(one.search, false)
  assert.equal(one.png.kind, 'lossless')
  assert.equal(one.png.oxipngLevel, 2)
  assert.ok(five.jpegQuality < one.jpegQuality)
  const two = resolveCompressionProfile({ mode: 'level', level: 2 })
  const three = resolveCompressionProfile({ mode: 'level', level: 3 })
  assert.equal(two.png.kind, 'search')
  assert.equal(two.png.maxColors, 256)
  assert.deepEqual(two.png.ladder, [256, 192, 128])
  assert.deepEqual(three.png.ladder, [192, 128, 64, 32, 16, 8, 4])
  assert.deepEqual(resolveCompressionProfile({ mode: 'level', level: 4 }).png.ladder, [96, 64, 32, 16, 8, 4])
  assert.deepEqual(five.png.ladder, [48, 32, 16, 8, 4])
  assert.ok(five.png.maxColors < two.png.maxColors)
  assert.ok(five.png.maxColors < three.png.maxColors)
  assert.equal(five.webpMethod, 6)
})

test('smart mode searches and custom mode keeps the panel quality', () => {
  const smart = resolveCompressionProfile({ mode: 'smart' })
  assert.equal(smart.search, true)
  assert.equal(smart.allowPhotoPalette, true)
  assert.equal(smart.probeLower, true)
  assert.equal(smart.jpegQuality, 85)
  const custom = resolveCompressionProfile({
    mode: 'custom',
    quality: 42,
    pngEncoder: 'oxipng',
    pngColors: 64,
    pngDither: 0.2,
    extreme: true,
    webpCustom: { method: 2 },
    avifCustom: { quality: 33 },
  })
  assert.equal(custom.search, false)
  assert.equal(custom.jpegQuality, 42)
  assert.equal(custom.png.colors, 64)
  assert.equal(custom.webpMethod, 2)
  assert.equal(custom.avifQuality, 33)
})
