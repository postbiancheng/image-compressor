import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { gifDropsAnimation, inspectGif } from '../src/compress/gif-frames.mjs'

const fixtures = join(dirname(fileURLToPath(import.meta.url)), 'e2e', 'fixtures')

test('a static GIF is one complete frame', () => {
  const info = inspectGif(readFileSync(join(fixtures, 'anim.gif')))
  assert.equal(info.gif, true)
  assert.equal(info.frames, 1)
  assert.equal(info.animated, false)
  assert.equal(info.uncertain, false)
  assert.equal(gifDropsAnimation(info), false)
})

test('a two-frame GIF is animated and must not be treated as preserved', () => {
  const info = inspectGif(readFileSync(join(fixtures, 'motion.gif')))
  assert.equal(info.gif, true)
  assert.equal(info.frames, 2)
  assert.equal(info.animated, true)
  assert.equal(info.uncertain, false)
  assert.equal(gifDropsAnimation(info), true)
})

test('a truncated GIF after one frame is uncertain instead of silently static', () => {
  const complete = readFileSync(join(fixtures, 'anim.gif'))
  const cut = complete.subarray(0, complete.length - 1)
  const info = inspectGif(cut)
  assert.equal(info.gif, true)
  assert.equal(info.frames >= 1, true)
  assert.equal(info.uncertain, true)
  assert.equal(gifDropsAnimation(info), true)
})

test('non-GIF bytes and a header without frames are not animation warnings', () => {
  assert.deepEqual(inspectGif(Buffer.from('not-a-gif')), {
    gif: false,
    frames: 0,
    animated: false,
    uncertain: false,
  })
  const header = Buffer.from('GIF89a')
  const screen = Buffer.alloc(7)
  const info = inspectGif(Buffer.concat([header, screen]))
  assert.equal(info.gif, true)
  assert.equal(info.frames, 0)
  assert.equal(gifDropsAnimation(info), false)
})
