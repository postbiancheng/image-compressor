import { codecModulePaths, pngcrushAssetUrls } from './codec-config.mjs'
import { createCoreClient } from './core-client.mjs'
import { createEncoderClient } from './encoder-client.mjs'
import { createPngCodecClient } from './png-codec-client.mjs'
import { runPngcrush } from './pngcrush-client.mjs'

const pageHref = () => window.location.href

const wasmModuleCache = new Map()
export const loadWasmModule = async (name) => {
  const path = codecModulePaths[name]
  if (!path) return null
  if (!wasmModuleCache.has(name)) {
    const url = new URL(path, pageHref()).href
    wasmModuleCache.set(name, import(/* @vite-ignore */ url).then((mod) => mod.default()))
  }
  return wasmModuleCache.get(name)
}

const pngcrushUrls = pngcrushAssetUrls(pageHref())
export const pngcrushPromise = Promise.resolve((file, bruteForce, signal) => runPngcrush(file, bruteForce, {
  Worker,
  urls: pngcrushUrls,
  setTimeout,
  clearTimeout,
  signal,
}))

export function createBrowserEncoder() {
  return createEncoderClient({
    createWorker: () => new Worker(new URL('codecs/encoder-worker.js', window.location.href), { type: 'module' }),
    loadWasmModule,
  })
}

export function createBrowserPngCodec() {
  return createPngCodecClient({
    createWorker: () => new Worker(new URL('codecs/png/png-worker.js', window.location.href), { type: 'module' }),
  })
}

export function createBrowserCore() {
  return createCoreClient({
    createWorker: () => new Worker(new URL('codecs/qingya-worker.js', window.location.href), { type: 'module' }),
  })
}
