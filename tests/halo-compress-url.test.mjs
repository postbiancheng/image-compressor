import assert from 'node:assert/strict'
import test from 'node:test'
import { resolveQingyaWasmUrl } from '../src/runtime/qingya-url.mjs'

test('qingya-core is resolved next to the page, not at the site root', () => {
  assert.equal(
    resolveQingyaWasmUrl('https://example.com/tools/qingya/index.html'),
    'https://example.com/tools/qingya/qingya-core/qingya_core.js',
  )
  assert.equal(
    resolveQingyaWasmUrl('file:///home/user/dist/index.html'),
    'file:///home/user/dist/qingya-core/qingya_core.js',
  )
  assert.equal(resolveQingyaWasmUrl('https://example.com/tools/qingya/index.html').includes('/qingya-core/'), true)
  assert.equal(resolveQingyaWasmUrl('https://example.com/tools/qingya/').startsWith('https://example.com/qingya-core/'), false)
})
