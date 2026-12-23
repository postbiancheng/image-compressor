/** Codec paths and timeouts. The page href is passed in so tests do not need a window. */

export const codecModulePaths = {
  mozjpeg: 'codecs/mozjpeg/mozjpeg_enc.js',
  webp: 'codecs/webp/webp_enc.js',
  avif: 'codecs/avif/avif_enc.js',
}

export function codecModuleUrl(name, pageHref) {
  const path = codecModulePaths[name]
  if (!path) return ''
  return new URL(path, pageHref).href
}

export function pngCodecUrl(pageHref) {
  return new URL('codecs/png/index.mjs', pageHref).href
}

export function encoderWorkerUrl(pageHref) {
  return new URL('codecs/encoder-worker.js', pageHref).href
}

export function pngcrushAssetUrls(pageHref) {
  return {
    worker: new URL('codecs/pngcrush/worker.js', pageHref).href,
    module: new URL('codecs/pngcrush/pngcrush.js', pageHref).href,
    binary: new URL('codecs/pngcrush/pngcrush.wasm', pageHref).href,
  }
}

export function encodeTimeoutMs(width, height) {
  return Math.min(180000, 20000 + Math.ceil((width * height) / 1e6) * 15000)
}

export function encoderLabel(name) {
  return name === 'mozjpeg' ? 'MozJPEG' : name === 'webp' ? 'WebP' : 'AVIF'
}

export function pngcrushArgs(bruteForce) {
  return bruteForce
    ? ['-brute', '-rem', 'alla', '-nofilecheck', '-reduce']
    : ['-rem', 'alla', '-nofilecheck', '-reduce', '-m', '6']
}

export function pngcrushTimeoutMs(bruteForce) {
  return bruteForce ? 120000 : 20000
}
