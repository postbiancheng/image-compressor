import { createCompressor as create } from './create-compressor.mjs'

export { createReadSettings, targetOutputOf } from './settings.mjs'
export { COMPRESSION_LEVELS, normalizeLevel, normalizeMode, resolveCompressionProfile } from '../compress/compression-profile.mjs'
export { nameFor } from '../compress/output-policy.mjs'
export { resolveAssetBase } from '../runtime/asset-base.mjs'
export { SDK_ASSETS } from './index.mjs'

function packagedAssetBase() {
  // Keep this as string slicing. A literal new URL('./', import.meta.url)
  // is rewritten by the bundler into a data: URL and workers then miss codecs/.
  const href = String(import.meta.url || '')
  const cut = href.lastIndexOf('/')
  return cut >= 0 ? href.slice(0, cut + 1) : href
}

/** Packaged build: codecs sit next to halo-compress.mjs unless the host passes assetBase. */
export function createCompressor(options = {}) {
  return create({
    ...options,
    defaultAssetBase: options.assetBase || options.defaultAssetBase || packagedAssetBase(),
  })
}
