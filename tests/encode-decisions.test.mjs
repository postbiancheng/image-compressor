import assert from 'node:assert/strict'
import test from 'node:test'
import { codecModuleUrl, encodeTimeoutMs, encoderLabel, pngcrushArgs, pngcrushTimeoutMs } from '../src/runtime/codec-config.mjs'
import {
  acceptPaletteEncode,
  isPngcrushTimeout,
  outputMime,
  paletteMeanChannelError,
  pngSmartNeedsLossless,
  qualityScale,
} from '../src/compress/encode-decisions.mjs'

test('mime type, quality scale, and encoder labels stay on the old mapping', () => {
  assert.equal(outputMime('webp'), 'image/webp')
  assert.equal(outputMime('png'), 'image/png')
  assert.equal(outputMime('avif'), 'image/avif')
  assert.equal(outputMime('jpg'), 'image/jpeg')
  assert.equal(outputMime('gif'), 'image/jpeg')
  assert.equal(qualityScale('standard', 10), 0.85)
  assert.equal(qualityScale('custom', 80), 0.8)
  assert.equal(encoderLabel('mozjpeg'), 'MozJPEG')
  assert.equal(encoderLabel('webp'), 'WebP')
  assert.equal(encoderLabel('avif'), 'AVIF')
})

test('encoder and pngcrush timeouts grow with pixels and brute force', () => {
  assert.equal(encodeTimeoutMs(1, 1), 35000)
  assert.equal(encodeTimeoutMs(0, 0), 20000)
  assert.equal(encodeTimeoutMs(20000, 20000), 180000)
  assert.equal(pngcrushTimeoutMs(false), 20000)
  assert.equal(pngcrushTimeoutMs(true), 120000)
  assert.deepEqual(pngcrushArgs(false), ['-rem', 'alla', '-nofilecheck', '-reduce', '-m', '6'])
  assert.deepEqual(pngcrushArgs(true), ['-brute', '-rem', 'alla', '-nofilecheck', '-reduce'])
  assert.equal(codecModuleUrl('mozjpeg', 'https://example.com/app/index.html'), 'https://example.com/app/codecs/mozjpeg/mozjpeg_enc.js')
  assert.equal(codecModuleUrl('missing', 'https://example.com/'), '')
})

test('palette error samples channels and keeps a strictly smaller candidate', () => {
  const source = new Uint8Array([10, 20, 30, 255, 0, 0, 0, 255])
  const output = new Uint8Array([12, 20, 28, 255, 0, 0, 0, 255])
  assert.equal(paletteMeanChannelError(source, output), 4 / 6)
  const wide = new Uint8Array(32000 * 4)
  const stride = Math.max(4, Math.floor(wide.length / 4 / 8000) * 4)
  assert.equal(stride, 16)
  assert.equal(paletteMeanChannelError(new Uint8Array(0), new Uint8Array(0)), NaN)

  const small = { size: 10 }
  const large = { size: 20 }
  assert.equal(acceptPaletteEncode(null, large, 2), large)
  assert.equal(acceptPaletteEncode(large, small, 2), small)
  assert.equal(acceptPaletteEncode(small, large, 2), small)
  assert.equal(acceptPaletteEncode(small, large, 2.01), small)
})

test('png lossless fallback follows the smart-search status', () => {
  assert.equal(pngSmartNeedsLossless(null), false)
  assert.equal(pngSmartNeedsLossless({ plan: { preferLossless: true }, qualityStatus: 'ok' }), true)
  assert.equal(pngSmartNeedsLossless({ plan: {}, qualityStatus: 'unqualified' }), true)
  assert.equal(pngSmartNeedsLossless({ plan: {}, qualityStatus: 'timeout' }), true)
  assert.equal(pngSmartNeedsLossless({ plan: {}, qualityStatus: 'ok' }), false)
  assert.equal(isPngcrushTimeout(new Error('PNGCrush 处理超时')), true)
  assert.equal(isPngcrushTimeout(new Error('PNGCrush 处理失败')), false)
})
