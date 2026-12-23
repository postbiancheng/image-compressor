import assert from 'node:assert/strict'
import test from 'node:test'
import { normalizeJpgBackground, resolveTargetOutput } from '../src/compress/format-choice.mjs'
import { compressionWarning } from '../src/app/run-validation.mjs'

const ok = { sizeMode: 'original', maxEdge: 1920, cropRatioW: 16, cropRatioH: 9, cropWidth: 1920, cropHeight: 1080 }

test('resize settings use the same warnings as the compress button', () => {
  assert.equal(compressionWarning(ok), '')
  assert.equal(compressionWarning({ ...ok, sizeMode: 'width', maxEdge: 63 }), '请输入 64–16384 之间的整数像素值')
  assert.equal(compressionWarning({ ...ok, sizeMode: 'long', maxEdge: 16384 }), '')
  assert.equal(compressionWarning({ ...ok, sizeMode: 'custom', maxEdge: 1920.5 }), '请输入 64–16384 之间的整数像素值')
  assert.equal(compressionWarning({ ...ok, sizeMode: 'crop-ratio', cropRatioW: 0 }), '请填写有效的裁剪比例')
  assert.equal(compressionWarning({ ...ok, sizeMode: 'crop-size', cropHeight: 63 }), '请填写 64–16384 之间的裁剪宽高')
  assert.equal(compressionWarning({ ...ok, sizeMode: 'original', maxEdge: 1 }), '')
})

test('format choice and the JPEG fill color stay on the previous rules', () => {
  const jpeg = { name: 'a.jpg', type: 'image/jpeg' }
  const gif = { name: 'a.gif', type: 'image/gif' }
  assert.equal(resolveTargetOutput('original', 'png', jpeg), 'jpg')
  assert.equal(resolveTargetOutput('original', 'png', gif), 'jpg')
  assert.equal(resolveTargetOutput('specified', 'png', gif), 'png')
  assert.equal(normalizeJpgBackground('#112233'), '#112233')
  assert.equal(normalizeJpgBackground({ target: { value: '#abcdef' } }), '#abcdef')
  assert.equal(normalizeJpgBackground(''), '#ffffff')
  assert.equal(normalizeJpgBackground(null), '#ffffff')
})
