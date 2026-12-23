import assert from 'node:assert/strict'
import test from 'node:test'
import { MAX_EDGE, MAX_PIXELS, planFrame } from '../src/compress/resize-smart.mjs'

test('fixed width cannot explode a very tall image', () => {
  const frame = planFrame(64, 100000, { sizeMode: 'width', maxEdge: 16384 })
  assert.ok(frame.width <= MAX_EDGE)
  assert.ok(frame.height <= MAX_EDGE)
  assert.ok(frame.width * frame.height <= MAX_PIXELS)
  assert.ok(frame.width >= 1 && frame.height >= 1)
})

test('original mode downscales only when the source exceeds the budget', () => {
  const small = planFrame(800, 600, { sizeMode: 'original' })
  assert.deepEqual([small.width, small.height], [800, 600])
  const huge = planFrame(30000, 30000, { sizeMode: 'original' })
  assert.ok(huge.width * huge.height <= MAX_PIXELS)
  assert.ok(huge.width < 30000)
})

test('a zero dimension is rejected before a canvas is created', () => {
  assert.throws(() => planFrame(0, 100, { sizeMode: 'original' }), /图片尺寸无效/)
})
