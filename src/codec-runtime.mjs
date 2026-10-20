import { codecModulePaths, pngCodecUrl, pngcrushAssetUrls } from './codec-config.mjs'
import { createEncoderClient } from './encoder-client.mjs'
import { runPngcrush } from './pngcrush-client.mjs'

const pageHref = () => window.location.href

export const pngCodecPromise = import(/* @vite-ignore */ pngCodecUrl(pageHref()))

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
export const pngcrushPromise = Promise.resolve((file, bruteForce) => runPngcrush(file, bruteForce, {
  Worker,
  urls: pngcrushUrls,
  setTimeout,
  clearTimeout,
}))

export function createBrowserEncoder() {
  return createEncoderClient({
    createWorker: () => new Worker(new URL('codecs/encoder-worker.js', window.location.href), { type: 'module' }),
    loadWasmModule,
  })
}
