import assert from 'node:assert/strict'
import test from 'node:test'
import { MAX_SVG_BYTES, svgTooLarge } from '../src/svg-limit.mjs'

test('SVG input above 2MB is refused', () => {
  assert.equal(svgTooLarge(MAX_SVG_BYTES), false)
  assert.equal(svgTooLarge(MAX_SVG_BYTES + 1), true)
})
