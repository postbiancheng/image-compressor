import assert from 'node:assert/strict'
import test from 'node:test'
import { avifOptionsForMode, jpegOptionsForMode, webpOptionsForMode } from '../src/compress/encode-options.mjs'
import { jpegEncodeOptions } from '../src/compress/jpeg-smart.mjs'
import { webpEncodeOptions } from '../src/compress/webp-smart.mjs'

const dirty = { progressive: false, optimize: false, trellis: false, trellisLoops: 1, method: 0, lossless: true, sharpYuv: true, quality: 12, speed: 1 }

test('smart and level JPEG and WebP ignore the custom panel', () => {
  assert.deepEqual(jpegOptionsForMode('smart', 85, dirty), jpegEncodeOptions(85))
  assert.deepEqual(jpegOptionsForMode('level', 78, dirty), jpegEncodeOptions(78))
  assert.deepEqual(webpOptionsForMode('smart', 75, dirty, 5), webpEncodeOptions(75, 5))
  assert.equal(avifOptionsForMode('smart', 50, dirty).quality, 50)
  assert.equal(avifOptionsForMode('level', 40, dirty).speed, 6)
})

test('custom mode keeps the panel flags', () => {
  const jpeg = jpegOptionsForMode('custom', 70, dirty)
  assert.equal(jpeg.progressive, false)
  assert.equal(jpeg.optimize_coding, false)
  assert.equal(jpeg.trellis_multipass, false)
  assert.equal(jpeg.trellis_loops, 1)
  const webp = webpOptionsForMode('custom', 60, dirty)
  assert.equal(webp.method, 0)
  assert.equal(webp.lossless, 1)
  assert.equal(webp.use_sharp_yuv, 1)
  const avif = avifOptionsForMode('custom', 50, dirty)
  assert.equal(avif.quality, 12)
  assert.equal(avif.speed, 1)
})
