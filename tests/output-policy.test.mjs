import assert from 'node:assert/strict'
import test from 'node:test'
import { containerFormat, keepOriginalIfNotSmaller, nameFor, outputForOriginalFile } from '../src/compress/output-policy.mjs'
import { savingPercent, uniqueDownloadName } from '../src/app/batch-results.mjs'

const file = (name, size, type = '') => ({ name, size, type })

test('HEIC and GIF keep the encoded JPEG when the re-encode is larger', () => {
  const encoded = { size: 200 }
  const heic = file('photo.heic', 100, 'image/heic')
  const gif = file('anim.gif', 100, 'image/gif')
  assert.equal(containerFormat(heic), 'heic')
  assert.equal(outputForOriginalFile(heic), 'jpg')
  assert.equal(nameFor(heic, 'jpg'), 'photo.jpg')
  assert.equal(nameFor(gif, 'gif'), 'anim.gif')
  assert.equal(keepOriginalIfNotSmaller(heic, encoded, { unchanged: true, targetOutput: 'jpg' }), encoded)
  assert.equal(keepOriginalIfNotSmaller(gif, encoded, { unchanged: true, targetOutput: 'jpg' }), encoded)
})

test('a real JPEG that did not shrink is returned unchanged', () => {
  const encoded = { size: 200 }
  const jpeg = file('photo.jpg', 100, 'image/jpeg')
  assert.equal(keepOriginalIfNotSmaller(jpeg, encoded, { unchanged: true, targetOutput: 'jpg' }), jpeg)
  assert.equal(keepOriginalIfNotSmaller(jpeg, { size: 40 }, { unchanged: true, targetOutput: 'jpg' }).size, 40)
  assert.equal(keepOriginalIfNotSmaller(jpeg, encoded, { unchanged: false, targetOutput: 'jpg' }), encoded)
})

test('saving percent ignores files that did not finish', () => {
  const items = [
    { status: 'done', file: { size: 1000 }, result: { size: 400 } },
    { status: 'error', file: { size: 9000 }, result: null },
    { status: 'pending', file: { size: 9000 } },
  ]
  assert.equal(savingPercent(items), 60)
  assert.equal(savingPercent([]), 0)
})

test('ZIP names do not overwrite duplicates', () => {
  const used = new Set()
  assert.equal(uniqueDownloadName(used, 'photo.jpg'), 'photo.jpg')
  assert.equal(uniqueDownloadName(used, 'photo.jpg'), 'photo-2.jpg')
  assert.equal(uniqueDownloadName(used, 'photo.jpg'), 'photo-3.jpg')
  assert.equal(uniqueDownloadName(used, 'notes'), 'notes')
  assert.equal(uniqueDownloadName(used, 'notes'), 'notes-2')
})
