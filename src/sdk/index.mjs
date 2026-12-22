export { createCompressor } from './create-compressor.mjs'
export { createReadSettings, targetOutputOf } from './settings.mjs'
export { COMPRESSION_LEVELS, normalizeLevel, normalizeMode, resolveCompressionProfile } from '../compression-profile.mjs'
export { nameFor } from '../output-policy.mjs'
export { resolveAssetBase } from '../asset-base.mjs'

/** Files a host page must serve next to assetBase. */
export const SDK_ASSETS = ['codecs/', 'qingya-core/', 'heic-to.js']
