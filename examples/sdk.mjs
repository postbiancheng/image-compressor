/**
 * Other projects can copy dist-sdk/ and call the same compressor.
 *
 *   npm run build:sdk
 *   # serve dist-sdk/, then open example.html
 */
import { createCompressor } from '../dist-sdk/halo-compress.mjs'

const compressor = createCompressor({
  assetBase: new URL('../dist-sdk/', import.meta.url),
})

export async function compressOne(file) {
  return compressor.compress(file, {
    mode: 'smart',
    format: 'original',
  })
}

export function closeCompressor() {
  compressor.dispose()
}
