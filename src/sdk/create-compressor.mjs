import { optimize as optimizeSvg } from 'svgo/dist/svgo.browser.js'
import { compressFile } from '../compress/compress-file.mjs'
import { createBrowserRuntime } from '../runtime/codec-runtime.mjs'
import { isGif, isHeic } from '../runtime/file-intake.mjs'
import { GIF_KEPT_NOTICE } from '../compress/gif-frames.mjs'
import { canvasBlob, decodeEncoded, paintFrame, paletteError, readBitmap } from '../runtime/image-decode.mjs'
import { nameFor } from '../compress/output-policy.mjs'
import { rustFeatures } from '../compress/halo-compress-features.mjs'
import { createReadSettings, targetOutputOf } from './settings.mjs'

const noopFrame = async () => {}

function defaultPaintFrame() {
  if (typeof requestAnimationFrame === 'function') return paintFrame
  return noopFrame
}

function resultName(file, options, blob) {
  if (options.keepGifOriginal && isGif(file)) return nameFor(file, 'gif')
  if (blob?.haloNotice === GIF_KEPT_NOTICE) return nameFor(file, 'gif')
  return nameFor(file, targetOutputOf(file, options))
}

/**
 * Framework-agnostic compressor. Host pages must serve codecs/, halo-compress-core/,
 * and optionally heic-to.js from assetBase.
 */
export function createCompressor(config = {}) {
  const runtime = config.runtime || createBrowserRuntime({
    assetBase: config.assetBase || config.defaultAssetBase,
    pageHref: config.pageHref,
  })
  const features = { ...rustFeatures, ...(config.features || {}) }
  const decode = config.decode || {}
  const frame = config.paintFrame || defaultPaintFrame()
  const optimize = config.optimizeSvg || optimizeSvg

  const ioFor = (signal) => ({
    features,
    paintFrame: frame,
    readBitmap: decode.readBitmap || readBitmap,
    createCanvas: decode.createCanvas || (() => document.createElement('canvas')),
    paletteError: decode.paletteError || paletteError,
    decodeEncoded: decode.decodeEncoded || decodeEncoded,
    canvasBlob: decode.canvasBlob || canvasBlob,
    wasmBlob: (name, imageData, encodeOptions, type, fileSignal) => (
      runtime.encoder.wasmBlob(name, imageData, encodeOptions, type, fileSignal || signal)
    ),
    pngCodecPromise: Promise.resolve(runtime.pngCodec),
    pngcrushPromise: runtime.pngcrushPromise,
    optimizeSvg: optimize,
    coreAnalyze: (pixels, width, height) => runtime.core.coreAnalyze(pixels, width, height, signal),
    corePlan: (analysis, extreme) => runtime.core.corePlan(analysis, extreme, signal),
    coreCompare: (original, candidate, width, height, fast) => (
      runtime.core.coreCompare(original, candidate, width, height, fast, signal)
    ),
    coreJpegPlan: (analysis) => runtime.core.coreJpegPlan(analysis, signal),
    coreWebpPlan: (analysis) => runtime.core.coreWebpPlan(analysis, signal),
    coreAvifPlan: (analysis) => runtime.core.coreAvifPlan(analysis, signal),
    coreAdvise: (analysis) => runtime.core.coreAdvise(analysis, signal),
    signal,
  })

  async function compress(file, options = {}, hooks = {}) {
    if (!file) throw new Error('请提供要压缩的图片')
    const settings = { ...options, ...hooks.settings }
    const signal = hooks.signal || options.signal
    const onProgress = hooks.onProgress || options.onProgress
    if (isHeic(file)) await runtime.ensureHeic?.()
    const readSettings = createReadSettings(settings)
    const blob = await compressFile(file, onProgress, readSettings, ioFor(signal))
    return {
      blob,
      name: resultName(file, settings, blob),
      originalSize: file.size,
      size: blob.size,
      keptOriginal: blob === file || blob?.haloNotice === GIF_KEPT_NOTICE,
      notice: blob?.haloNotice || '',
    }
  }

  async function compressAll(files, options = {}, hooks = {}) {
    const list = Array.from(files || [])
    const results = []
    for (let index = 0; index < list.length; index += 1) {
      const file = list[index]
      hooks.onFileStart?.(file, index, list.length)
      const result = await compress(file, options, {
        ...hooks,
        onProgress: (label, fraction) => {
          hooks.onProgress?.(label, fraction, index, list.length)
          options.onProgress?.(label, fraction, index, list.length)
        },
      })
      results.push(result)
      hooks.onFileDone?.(result, index, list.length)
    }
    return results
  }

  return {
    assetBase: runtime.assetBase,
    compress,
    compressAll,
    dispose() {
      runtime.dispose?.()
    },
  }
}
