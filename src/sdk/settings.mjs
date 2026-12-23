import { normalizeLevel, normalizeMode } from '../compress/compression-profile.mjs'
import { normalizeJpgBackground, resolveTargetOutput } from '../compress/format-choice.mjs'

function outputFormat(format) {
  const value = String(format || 'original').toLowerCase()
  if (value === 'jpeg') return 'jpg'
  if (value === 'jpg' || value === 'png' || value === 'webp' || value === 'avif' || value === 'svg' || value === 'original') {
    return value
  }
  return 'original'
}

function jpegCustom(options) {
  const custom = options.jpeg || options.jpegCustom || {}
  return {
    progressive: custom.progressive ?? true,
    optimize: custom.optimize ?? true,
    trellis: custom.trellis ?? true,
    trellisLoops: custom.trellisLoops ?? 3,
  }
}

function webpCustom(options) {
  const custom = options.webp || options.webpCustom || {}
  return {
    method: custom.method ?? 4,
    lossless: Boolean(custom.lossless),
    sharpYuv: Boolean(custom.sharpYuv),
  }
}

function avifCustom(options) {
  const custom = options.avif || options.avifCustom || {}
  return {
    quality: custom.quality ?? 50,
    speed: custom.speed ?? 6,
  }
}

/** Turn a consumer options object into the settings compressFile reads. */
export function createReadSettings(options = {}) {
  const format = outputFormat(options.format)
  const formatMode = format === 'original' ? 'original' : 'specified'
  const output = format === 'original' ? 'jpg' : format
  const sizeMode = options.sizeMode || options.resize?.sizeMode || 'original'
  const resize = options.resize || options
  return () => ({
    targetOutputFor: (file) => resolveTargetOutput(formatMode, output, file),
    mode: normalizeMode(options.mode),
    level: normalizeLevel(options.level),
    jpgBackground: normalizeJpgBackground(options.jpgBackground || '#ffffff'),
    sizeMode,
    resizeOptions: {
      sizeMode,
      maxEdge: resize.maxEdge ?? options.maxEdge ?? 1920,
      cropRatioW: resize.cropRatioW ?? options.cropRatioW ?? 16,
      cropRatioH: resize.cropRatioH ?? options.cropRatioH ?? 9,
      cropWidth: resize.cropWidth ?? options.cropWidth ?? 1920,
      cropHeight: resize.cropHeight ?? options.cropHeight ?? 1080,
    },
    quality: options.quality ?? 85,
    keepGifOriginal: () => Boolean(options.keepGifOriginal),
    pngColors: options.pngColors ?? 128,
    pngDither: options.pngDither ?? 0.5,
    pngEncoder: options.pngEncoder || 'pngcrush',
    extreme: Boolean(options.extreme),
    jpegCustom: jpegCustom(options),
    webpCustom: webpCustom(options),
    avifCustom: avifCustom(options),
  })
}

export function targetOutputOf(file, options = {}) {
  return createReadSettings(options)().targetOutputFor(file)
}
