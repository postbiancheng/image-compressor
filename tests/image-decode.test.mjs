import assert from 'node:assert/strict'
import test from 'node:test'
import { canvasBlob, readBitmap } from '../src/image-decode.mjs'

test('HEIC decoding asks HeicTo for a bitmap', async () => {
  const bitmap = { width: 2, height: 3 }
  const calls = []
  const result = await readBitmap({ name: 'photo.heif', type: 'image/heif', size: 10 }, {
    heicTo: (options) => {
      calls.push(options)
      return bitmap
    },
  })
  assert.equal(result, bitmap)
  assert.equal(calls[0].type, 'bitmap')
  assert.equal(calls[0].blob.size, 10)
})

test('a missing HEIC decoder is reported', async () => {
  await assert.rejects(
    () => readBitmap({ name: 'photo.heic', type: '', size: 4 }, { heicTo: null }),
    /HEIC 解码器未加载/,
  )
})

test('createImageBitmap failure uses the Image element', async () => {
  const image = { decode: async () => { image.decoded = true } }
  const revoked = []
  let bitmapCalls = 0
  const result = await readBitmap({ name: 'icon.svg', type: 'image/svg+xml', size: 8 }, {
    hasCreateImageBitmap: true,
    createImageBitmap: async () => { bitmapCalls += 1; throw new Error('svg') },
    Image: class { constructor() { return image } },
    createObjectURL: () => 'blob:svg',
    revokeObjectURL: (url) => revoked.push(url),
  })
  assert.equal(result, image)
  assert.equal(bitmapCalls, 1)
  assert.equal(image.src, 'blob:svg')
  assert.equal(image.decoded, true)
  assert.deepEqual(revoked, ['blob:svg'])
})

test('canvas encoding rejects an empty blob', async () => {
  const canvas = {
    toBlob(callback, type, quality) {
      canvas.seen = { type, quality }
      callback(null)
    },
  }
  await assert.rejects(canvasBlob(canvas, 'image/jpeg', 0.85), /浏览器未能编码此图片/)
  assert.deepEqual(canvas.seen, { type: 'image/jpeg', quality: 0.85 })
})
