import assert from 'node:assert/strict'
import test from 'node:test'
import { assetUrl, resolveAssetBase } from '../src/runtime/asset-base.mjs'
import { heicDecoderUrl } from '../src/runtime/heic-loader.mjs'
import { codecModuleUrl, encoderWorkerUrl, pngcrushAssetUrls } from '../src/runtime/codec-config.mjs'

test('asset base defaults to the page folder and keeps a trailing slash', () => {
  assert.equal(
    resolveAssetBase('', 'https://example.com/tools/qingya/index.html'),
    'https://example.com/tools/qingya/',
  )
  assert.equal(
    resolveAssetBase('/vendor/qingya', 'https://app.example.com/editor/'),
    'https://app.example.com/vendor/qingya/',
  )
  assert.equal(
    resolveAssetBase('https://cdn.example.com/qingya', 'https://app.example.com/'),
    'https://cdn.example.com/qingya/',
  )
})

test('codec workers and the HEIC decoder resolve from the asset folder', () => {
  const base = resolveAssetBase('/vendor/qingya', 'https://app.example.com/page')
  assert.equal(assetUrl(base, 'codecs/encoder-worker.js'), 'https://app.example.com/vendor/qingya/codecs/encoder-worker.js')
  assert.equal(encoderWorkerUrl(base), 'https://app.example.com/vendor/qingya/codecs/encoder-worker.js')
  assert.equal(codecModuleUrl('mozjpeg', base), 'https://app.example.com/vendor/qingya/codecs/mozjpeg/mozjpeg_enc.js')
  assert.equal(pngcrushAssetUrls(base).binary, 'https://app.example.com/vendor/qingya/codecs/pngcrush/pngcrush.wasm')
  assert.equal(heicDecoderUrl(base), 'https://app.example.com/vendor/qingya/heic-to.js')
})

test('a relative asset base without a page address is rejected', () => {
  assert.throws(() => resolveAssetBase('./qingya'), /页面地址/)
})
