/**
 * Level-mode PNG search. Each preset has a color ceiling, tries a short
 * palette ladder under that ceiling, and keeps the lossless encode when it
 * is smaller or when no palette candidate passes the level gate.
 */

import { highColorAccepts, photoAccepts, qualityAccepts } from './png-smart.mjs'

export const LEVEL_PNG = {
  1: { kind: 'lossless', oxipngLevel: 2 },
  2: { kind: 'search', maxColors: 256, ladder: [256, 192, 128], dither: 0.85, oxipngLevel: 2, gate: 'strict' },
  3: { kind: 'search', maxColors: 192, ladder: [192, 128, 64, 32, 16, 8, 4], dither: 1, oxipngLevel: 2, gate: 'balanced' },
  4: { kind: 'search', maxColors: 96, ladder: [96, 64, 32, 16, 8, 4], dither: 1, oxipngLevel: 3, gate: 'strong' },
  5: { kind: 'search', maxColors: 48, ladder: [48, 32, 16, 8, 4], dither: 1, oxipngLevel: 4, gate: 'extreme' },
}

function within(metrics, mae, edge, alpha, alphaEdge) {
  if (!metrics || metrics.mae > mae || metrics.edgeError > edge) return false
  if (metrics.alphaError != null && metrics.alphaError > alpha) return false
  if (metrics.alphaEdgeError > alphaEdge) return false
  return true
}

/**
 * Palettes below 16 colors are only for flat graphics. A pale gradient can
 * band while MAE and SSIM still look small, and the analyzer reports that
 * extra color spread as entropy. 0.10 keeps the pale grid and placeholder
 * art, and leaves the purchase-card gradients on the higher palette.
 */
export function flatPaletteAccepts(metrics, colorEntropy) {
  if (!within(metrics, 1.5, 5, 1, 8)) return false
  if ((metrics.ssim ?? 0) < 0.983) return false
  return colorEntropy != null && colorEntropy <= 0.10
}

function compositedLuminance(pixels, index) {
  const alpha = pixels[index + 3] / 255
  return (0.2126 * pixels[index] + 0.7152 * pixels[index + 1] + 0.0722 * pixels[index + 2]) * alpha
}

function chromaOf(pixels, index) {
  return Math.max(pixels[index], pixels[index + 1], pixels[index + 2])
    - Math.min(pixels[index], pixels[index + 1], pixels[index + 2])
}

function rawLuminance(pixels, index) {
  return 0.2126 * pixels[index] + 0.7152 * pixels[index + 1] + 0.0722 * pixels[index + 2]
}

function countStrokeMarks(marked, width, height) {
  const seen = new Uint8Array(marked.length)
  let strokes = 0
  for (let pixel = 0; pixel < marked.length; pixel += 1) {
    if (!marked[pixel] || seen[pixel]) continue
    let size = 0
    const stack = [pixel]
    seen[pixel] = 1
    while (stack.length) {
      const current = stack.pop()
      size += 1
      const x = current % width
      const y = Math.floor(current / width)
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          if (dx === 0 && dy === 0) continue
          const nextX = x + dx
          const nextY = y + dy
          if (nextX < 0 || nextY < 0 || nextX >= width || nextY >= height) continue
          const next = nextY * width + nextX
          if (!marked[next] || seen[next]) continue
          seen[next] = 1
          stack.push(next)
        }
      }
    }
    if (size >= 4) strokes += 1
  }
  return strokes
}

/**
 * 清晰 and 均衡 reject a palette that turns nearly invisible dark marks
 * into separated colored outlines. The plan illustration subtitle is a
 * low-alpha black band; a 128-color encode lifts those glyphs into blue
 * edges. A light fringe, or one compact shadow that picks up a nearby hue,
 * does not trip the check.
 */
export function levelStrokeKeeps(source, candidate, width) {
  if (!source || !candidate || source.length !== candidate.length || source.length % 4 !== 0) return false
  const pixelCount = source.length / 4
  const imageWidth = width == null ? pixelCount : width
  if (!Number.isInteger(imageWidth) || imageWidth <= 0 || pixelCount % imageWidth !== 0) return false
  const imageHeight = pixelCount / imageWidth
  const marked = new Uint8Array(pixelCount)
  let outlined = 0
  for (let pixel = 0, index = 0; pixel < pixelCount; pixel += 1, index += 4) {
    const alpha = source[index + 3]
    if (alpha === 0 || alpha >= 200) continue
    if (chromaOf(source, index) > 16 || compositedLuminance(source, index) > 3) continue
    if (rawLuminance(source, index) > 40) continue
    const lifted = compositedLuminance(candidate, index)
    if (chromaOf(candidate, index) >= 24 && lifted >= 6 && lifted >= compositedLuminance(source, index) + 3) {
      marked[pixel] = 1
      outlined += 1
    }
  }
  if (outlined < 100) return true
  return countStrokeMarks(marked, imageWidth, imageHeight) < 6
}

/**
 * Level gates stay stricter at 清晰 and open toward 极限.
 * Photo cutouts keep a soft fringe, so high-color level encodes may use the
 * photo gate. Lower palettes on those same images need a wider alpha-edge
 * allowance or the level would fall back to a near-original lossless file.
 */
export function levelPngAccepts(gate, metrics, colors, colorEntropy) {
  if (colors > 0 && colors < 16) return flatPaletteAccepts(metrics, colorEntropy)
  if (gate === 'strict') {
    if (qualityAccepts(metrics)) return true
    if (colors >= 192 && highColorAccepts(metrics)) return true
    return colors >= 192 && photoAccepts(metrics)
  }
  if (gate === 'balanced') {
    if (within(metrics, 3, 12, 2, 10)) return true
    return colors >= 64 && within(metrics, 7, 18, 2.5, 18)
  }
  if (gate === 'strong') {
    if (within(metrics, 5, 16, 3, 12)) return true
    return colors >= 32 && within(metrics, 8, 18, 4, 30)
  }
  if (gate === 'extreme') return within(metrics, 11, 18, 8, 48)
  return false
}

function preferSmaller(current, next) {
  if (!current) return next
  if (next.size < current.size) return next
  if (next.size > current.size) return current
  return (next.colors || 9999) >= (current.colors || 0) ? next : current
}

export async function searchLevelPng({
  pixels,
  width,
  height,
  profile,
  encode,
  optimise,
  decode,
  compare,
  colorEntropy = null,
}) {
  const losslessBlob = await optimise(pixels, width, height, profile.oxipngLevel || 2)
  let best = { size: losslessBlob.size, bytes: losslessBlob, colors: 9999, accepted: true }
  const attempts = [{ colors: 0, accepted: true, size: losslessBlob.size }]

  for (const colors of profile.ladder || []) {
    if (colors > (profile.maxColors || colors)) continue
    const encoded = await encode(colors, profile.dither, Boolean(profile.extreme))
    const decoded = await decode(encoded)
    const metrics = await compare(pixels, decoded, width, height, false)
    const strokeSafe = profile.gate !== 'strict' && profile.gate !== 'balanced'
      ? true
      : levelStrokeKeeps(pixels, decoded, width)
    const accepted = strokeSafe && levelPngAccepts(profile.gate, metrics, colors, colorEntropy)
    attempts.push({
      colors,
      accepted,
      size: encoded.size,
      mae: metrics?.mae ?? null,
      edge: metrics?.edgeError ?? null,
    })
    if (!accepted) continue
    best = preferSmaller(best, { size: encoded.size, bytes: encoded, colors, accepted: true, metrics })
  }

  return { output: best, attempts }
}
