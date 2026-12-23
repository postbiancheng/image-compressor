import assert from 'node:assert/strict'
import test from 'node:test'
import { resolveHaloCompressWasmUrl } from '../src/runtime/halo-compress-url.mjs'

test('halo-compress-core is resolved next to the page, not at the site root', () => {
  assert.equal(
    resolveHaloCompressWasmUrl('https://example.com/tools/halo-compress/index.html'),
    'https://example.com/tools/halo-compress/halo-compress-core/halo_compress_core.js',
  )
  assert.equal(
    resolveHaloCompressWasmUrl('file:///home/user/dist/index.html'),
    'file:///home/user/dist/halo-compress-core/halo_compress_core.js',
  )
  assert.equal(resolveHaloCompressWasmUrl('https://example.com/tools/halo-compress/index.html').includes('/halo-compress-core/'), true)
  assert.equal(resolveHaloCompressWasmUrl('https://example.com/tools/halo-compress/').startsWith('https://example.com/halo-compress-core/'), false)
})
