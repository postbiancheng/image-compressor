export { createCompressor } from './create-compressor.mjs'
export { createReadSettings, targetOutputOf } from './settings.mjs'
export { COMPRESSION_LEVELS, normalizeLevel, normalizeMode, resolveCompressionProfile } from '../compress/compression-profile.mjs'
export { nameFor } from '../compress/output-policy.mjs'
export { resolveAssetBase } from '../runtime/asset-base.mjs'

/** Files a host page must serve next to assetBase. */
export const SDK_ASSETS = ['codecs/', 'halo-compress-core/', 'heic-to.js']
