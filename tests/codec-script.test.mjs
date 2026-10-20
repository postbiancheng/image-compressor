import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

test('codec sync copies static files from node_modules', async () => {
  const source = await readFile(new URL('../scripts/sync-codecs.mjs', import.meta.url), 'utf8')
  assert.equal(source.includes('/Users/'), false)
  assert.equal(source.includes('embedded-codecs'), false)
  assert.match(source, /node_modules\/@squoosh-kit\/mozjpeg/)
  assert.match(source, /node_modules\/heic-to/)
  assert.match(source, /public\/codecs\/mozjpeg\/mozjpeg_enc\.wasm/)
})

test('the encoder worker loads static codec modules', async () => {
  const source = await readFile(new URL('../public/codecs/encoder-worker.js', import.meta.url), 'utf8')
  assert.match(source, /\.\/mozjpeg\/mozjpeg_enc\.js/)
  assert.match(source, /\.\/webp\/webp_enc\.js/)
  assert.match(source, /\.\/avif\/avif_enc\.js/)
  assert.equal(source.includes('embedded-codecs'), false)
  assert.equal(source.includes('atob'), false)
})
