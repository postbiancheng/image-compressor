import assert from 'node:assert/strict'
import test from 'node:test'
import { triggerDownload, zipEntries } from '../src/app/download-batch.mjs'

test('zip entries rename duplicates in list order', () => {
  const entries = zipEntries([
    { result: { name: 'photo.jpg', blob: 'a' } },
    { result: { name: 'photo.jpg', blob: 'b' } },
    { result: { name: 'notes', blob: 'c' } },
  ])
  assert.deepEqual(entries.map((entry) => entry.name), ['photo.jpg', 'photo-2.jpg', 'notes'])
  assert.deepEqual(entries.map((entry) => entry.blob), ['a', 'b', 'c'])
})

test('a download clicks a named anchor and revokes the object URL', () => {
  const blob = new Blob(['hi'])
  const env = {
    createObjectURL(value) {
      assert.equal(value, blob)
      return 'blob:download'
    },
    revokeObjectURL(url) { env.revoked = url },
    createElement() {
      const anchor = { click() { env.clicked = true } }
      env.anchor = anchor
      return anchor
    },
    setTimeout(fn, delay) {
      env.delay = delay
      env.fn = fn
    },
  }
  triggerDownload(blob, 'photo.jpg', env)
  assert.equal(env.clicked, true)
  assert.equal(env.anchor.href, 'blob:download')
  assert.equal(env.anchor.download, 'photo.jpg')
  assert.equal(env.delay, 1200)
  env.fn()
  assert.equal(env.revoked, 'blob:download')
})
