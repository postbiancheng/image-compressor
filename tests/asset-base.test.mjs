import assert from 'node:assert/strict'
import test from 'node:test'
import { assetUrl, resolveAssetBase } from '../src/runtime/asset-base.mjs'
import { heicDecoderUrl } from '../src/runtime/heic-loader.mjs'
import { codecModuleUrl, encoderWorkerUrl, pngcrushAssetUrls } from '../src/runtime/codec-config.mjs'

test('asset base defaults to the page folder and keeps a trailing slash', () => {
  assert.equal(
    resolveAssetBase('', 'https://example.com/tools/halo-compress/index.html'),
    'https://example.com/tools/halo-compress/',
  )
  assert.equal(
    resolveAssetBase('/vendor/halo-compress', 'https://app.example.com/editor/'),
    'https://app.example.com/vendor/halo-compress/',
  )
  assert.equal(
    resolveAssetBase('https://cdn.example.com/halo-compress', 'https://app.example.com/'),
    'https://cdn.example.com/halo-compress/',
  )
})

test('codec workers and the HEIC decoder resolve from the asset folder', () => {
  const base = resolveAssetBase('/vendor/halo-compress', 'https://app.example.com/page')
  assert.equal(assetUrl(base, 'codecs/encoder-worker.js'), 'https://app.example.com/vendor/halo-compress/codecs/encoder-worker.js')
  assert.equal(encoderWorkerUrl(base), 'https://app.example.com/vendor/halo-compress/codecs/encoder-worker.js')
  assert.equal(codecModuleUrl('mozjpeg', base), 'https://app.example.com/vendor/halo-compress/codecs/mozjpeg/mozjpeg_enc.js')
  assert.equal(pngcrushAssetUrls(base).binary, 'https://app.example.com/vendor/halo-compress/codecs/pngcrush/pngcrush.wasm')
  assert.equal(heicDecoderUrl(base), 'https://app.example.com/vendor/halo-compress/heic-to.js')
})

test('a relative asset base without a page address is rejected', () => {
  assert.throws(() => resolveAssetBase('./halo-compress'), /页面地址/)
})
