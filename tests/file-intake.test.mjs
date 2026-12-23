import assert from 'node:assert/strict'
import test from 'node:test'
import { collectDroppedFiles, fileKey, filesToAdd, isGif, isHeic, isSupported, isSvg, readEntryFiles, readHandleFiles } from '../src/runtime/file-intake.mjs'

const file = (name, size = 10, type = '', lastModified = 1) => ({ name, size, type, lastModified })

test('support checks use the extension or the image mime type', () => {
  assert.equal(isSupported(file('a.JPG')), true)
  assert.equal(isSupported(file('a.bin', 10, 'image/webp')), true)
  assert.equal(isSupported(file('a.txt', 10, 'text/plain')), false)
  assert.equal(isHeic(file('a.HEIF')), true)
  assert.equal(isHeic(file('a.bin', 10, 'image/heic')), true)
  assert.equal(isHeic(file('a.jpg', 10, 'image/jpeg')), false)
  assert.equal(isGif(file('a.GIF')), true)
  assert.equal(isGif(file('a.bin', 10, 'image/gif')), true)
  assert.equal(isGif(file('a.jpg')), false)
  assert.equal(isSvg(file('a.svg')), true)
  assert.equal(isSvg(file('a.bin', 10, 'image/svg+xml')), true)
})

test('files already queued, and duplicates in one drop, are not added twice', () => {
  const first = file('a.jpg', 10, 'image/jpeg', 5)
  const existing = [{ file: first }]
  const { skipped, additions } = filesToAdd(existing, [
    null,
    file('notes.txt', 4, 'text/plain'),
    first,
    file('a.jpg', 10, 'image/jpeg', 5),
    file('b.png', 3, 'image/png', 9),
  ])
  assert.equal(skipped, 1)
  assert.deepEqual(additions.map(fileKey), [fileKey(file('b.png', 3, 'image/png', 9))])
})

test('directory entries and handles are flattened', async () => {
  const nested = file('nested.png')
  const top = file('top.jpg')
  const entry = {
    isDirectory: true,
    createReader() {
      let sent = false
      return {
        readEntries(resolve) {
          if (sent) {
            resolve([])
            return
          }
          sent = true
          resolve([{ isFile: true, file: (ok) => ok(nested) }])
        },
      }
    },
  }
  assert.deepEqual(await readEntryFiles(entry), [nested])

  const handle = {
    kind: 'directory',
    async *values() {
      yield { kind: 'file', getFile: async () => top }
      yield {
        kind: 'directory',
        async *values() {
          yield { kind: 'file', getFile: async () => nested }
        },
      }
    },
  }
  assert.deepEqual(await readHandleFiles(handle), [top, nested])
})

test('a drop falls back to getAsFile when the directory handle fails', async () => {
  const recovered = file('recovered.jpg')
  const direct = file('direct.png')
  const dropped = await collectDroppedFiles([
    {
      getAsFileSystemHandle: async () => { throw new Error('denied') },
      getAsFile: () => recovered,
    },
    { getAsFile: () => direct },
  ])
  assert.deepEqual(dropped, [recovered, direct])
})
