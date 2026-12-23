import { codecModulePaths, pngcrushAssetUrls } from './codec-config.mjs'
import { resolveAssetBase } from './asset-base.mjs'
import { createCoreClient } from './core-client.mjs'
import { createEncoderClient } from './encoder-client.mjs'
import { ensureHeicDecoder } from './heic-loader.mjs'
import { createPngCodecClient } from './png-codec-client.mjs'
import { runPngcrush } from './pngcrush-client.mjs'

/**
 * Browser codecs, workers, and halo-compress-core.
 * Asset URLs follow assetBase so another page can host the same files.
 */
export function createBrowserRuntime(options = {}) {
  const assetBase = resolveAssetBase(options.assetBase, options.pageHref)
  const wasmModuleCache = new Map()

  const loadWasmModule = async (name) => {
    const path = codecModulePaths[name]
    if (!path) return null
    if (!wasmModuleCache.has(name)) {
      const url = new URL(path, assetBase).href
      wasmModuleCache.set(name, import(/* @vite-ignore */ url).then((mod) => mod.default()))
    }
    return wasmModuleCache.get(name)
  }

  const encoder = createEncoderClient({
    createWorker: () => new Worker(new URL('codecs/encoder-worker.js', assetBase), { type: 'module' }),
    loadWasmModule,
  })
  const pngCodec = createPngCodecClient({
    createWorker: () => new Worker(new URL('codecs/png/png-worker.js', assetBase), { type: 'module' }),
  })
  const core = createCoreClient({
    createWorker: () => new Worker(new URL('codecs/halo-compress-worker.js', assetBase), { type: 'module' }),
  })
  const crushUrls = pngcrushAssetUrls(assetBase)
  const pngcrush = (file, bruteForce, signal) => runPngcrush(file, bruteForce, {
    Worker,
    urls: crushUrls,
    setTimeout,
    clearTimeout,
    signal,
  })

  return {
    assetBase,
    encoder,
    pngCodec,
    core,
    pngcrushPromise: Promise.resolve(pngcrush),
    ensureHeic: () => ensureHeicDecoder(assetBase),
    dispose() {
      encoder.terminate?.()
      pngCodec.terminate?.()
      core.terminate?.()
    },
  }
}

export function createBrowserEncoder(options) {
  return createBrowserRuntime(options).encoder
}

export function createBrowserPngCodec(options) {
  return createBrowserRuntime(options).pngCodec
}

export function createBrowserCore(options) {
  return createBrowserRuntime(options).core
}
