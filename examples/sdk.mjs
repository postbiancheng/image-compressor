/**
 * Other projects can copy dist-sdk/ and call the same compressor.
 *
 *   npm run build:sdk
 *   # serve dist-sdk/ from the host app, then:
 */
import { createCompressor } from '../dist-sdk/qingya.mjs'

const compressor = createCompressor({
  assetBase: new URL('../dist-sdk/', import.meta.url),
})

export async function compressOne(file) {
  const result = await compressor.compress(file, {
    mode: 'smart',
    format: 'original',
  })
  return result
}
