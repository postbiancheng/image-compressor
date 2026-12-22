/** Pure decisions shared by the PNG fallback and the encode orchestrator. */

export const PNG_PROBE_COLORS = [64, 16, 4]

export function outputMime(targetOutput) {
  if (targetOutput === 'webp') return 'image/webp'
  if (targetOutput === 'png') return 'image/png'
  if (targetOutput === 'avif') return 'image/avif'
  return 'image/jpeg'
}

export function qualityScale(mode, quality) {
  if (mode === 'custom' || mode === 'level') return quality / 100
  return 0.85
}

export function paletteMeanChannelError(pixels, output) {
  const stride = Math.max(4, Math.floor(pixels.length / 4 / 8000) * 4)
  let sum = 0
  let count = 0
  for (let index = 0; index < pixels.length; index += stride) {
    for (let channel = 0; channel < 3; channel += 1) {
      sum += Math.abs(pixels[index + channel] - output[index + channel])
      count += 1
    }
  }
  return sum / count
}

export function acceptPaletteEncode(chosen, encoded, error) {
  if (error <= 2 && (!chosen || encoded.size < chosen.size)) return encoded
  return chosen
}

export function pngSmartNeedsLossless(pngSmart) {
  return Boolean(pngSmart && (
    pngSmart.plan?.preferLossless
    || pngSmart.qualityStatus === 'lossless'
    || pngSmart.qualityStatus === 'unqualified'
    || pngSmart.qualityStatus === 'timeout'
  ))
}

export function isPngcrushTimeout(error) {
  return String(error?.message || '').includes('超时')
}
