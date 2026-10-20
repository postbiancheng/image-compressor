import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

test('codec generation reads node_modules instead of a developer machine path', async () => {
  const source = await readFile(new URL('../scripts/make-standalone.mjs', import.meta.url), 'utf8')
  assert.equal(source.includes('/Users/'), false)
  assert.match(source, /node_modules\/@squoosh-kit\/mozjpeg/)
  assert.match(source, /node_modules\/heic-to/)
})
