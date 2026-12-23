import assert from 'node:assert/strict'
import test from 'node:test'
import { canvasBlob, HEIC_DECODE_FAILED, HEIC_DECODER_MISSING, readBitmap } from '../src/runtime/image-decode.mjs'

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

test('a missing HEIC decoder explains what to do', async () => {
  await assert.rejects(
    () => readBitmap({ name: 'photo.heic', type: '', size: 4 }, { heicTo: null }),
    (error) => error.message === HEIC_DECODER_MISSING && /解码器未加载/.test(error.message) && /Safari/.test(error.message) && /JPG/.test(error.message),
  )
})

test('a browser that can decode HEIC does not call the bundled decoder', async () => {
  const bitmap = { width: 4, height: 4 }
  let calls = 0
  const result = await readBitmap({ name: 'photo.heic', type: 'image/heic', size: 8 }, {
    hasCreateImageBitmap: true,
    createImageBitmap: async () => bitmap,
    heicTo: () => { calls += 1 },
  })
  assert.equal(result, bitmap)
  assert.equal(calls, 0)
})

test('HEIC falls back to the bundled decoder, and a decode failure stays specific', async () => {
  const bitmap = { width: 2, height: 2 }
  const decoded = await readBitmap({ name: 'photo.heic', type: 'image/heic', size: 8 }, {
    hasCreateImageBitmap: true,
    createImageBitmap: async () => { throw new Error('unsupported') },
    heicTo: () => bitmap,
  })
  assert.equal(decoded, bitmap)
  await assert.rejects(
    () => readBitmap({ name: 'photo.heic', type: 'image/heic', size: 8 }, {
      hasCreateImageBitmap: true,
      createImageBitmap: async () => { throw new Error('unsupported') },
      heicTo: async () => { throw new Error('libheif: no image') },
    }),
    (error) => error.message === HEIC_DECODE_FAILED && /Safari/.test(error.message) && /JPG/.test(error.message),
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
