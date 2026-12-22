/**
 * Level-mode PNG search. Each preset has a color ceiling, tries a short
 * palette ladder under that ceiling, and keeps the lossless encode when it
 * is smaller or when no palette candidate passes the level gate.
 */

import { highColorAccepts, photoAccepts, qualityAccepts } from './png-smart.mjs'

export const LEVEL_PNG = {
  1: { kind: 'lossless', oxipngLevel: 2 },
  2: { kind: 'search', maxColors: 256, ladder: [256, 192, 128], dither: 0.85, oxipngLevel: 2, gate: 'strict' },
  3: { kind: 'search', maxColors: 192, ladder: [192, 128, 64, 32, 16], dither: 1, oxipngLevel: 2, gate: 'balanced' },
  4: { kind: 'search', maxColors: 96, ladder: [96, 64, 32, 16], dither: 1, oxipngLevel: 3, gate: 'strong' },
  5: { kind: 'search', maxColors: 48, ladder: [48, 32, 16], dither: 1, oxipngLevel: 4, gate: 'extreme' },
}

function within(metrics, mae, edge, alpha, alphaEdge) {
  if (!metrics || metrics.mae > mae || metrics.edgeError > edge) return false
  if (metrics.alphaError != null && metrics.alphaError > alpha) return false
  if (metrics.alphaEdgeError > alphaEdge) return false
  return true
}

/**
 * Level gates stay stricter at 清晰 and open toward 极限.
 * Photo cutouts keep a soft fringe, so high-color level encodes may use the
 * photo gate. Lower palettes on those same images need a wider alpha-edge
 * allowance or the level would fall back to a near-original lossless file.
 */
export function levelPngAccepts(gate, metrics, colors) {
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
}) {
  const losslessBlob = await optimise(pixels, width, height, profile.oxipngLevel || 2)
  let best = { size: losslessBlob.size, bytes: losslessBlob, colors: 9999, accepted: true }
  const attempts = [{ colors: 0, accepted: true, size: losslessBlob.size }]

  for (const colors of profile.ladder || []) {
    if (colors > (profile.maxColors || colors)) continue
    const encoded = await encode(colors, profile.dither, Boolean(profile.extreme))
    const decoded = await decode(encoded)
    const metrics = await compare(pixels, decoded, width, height, false)
    const accepted = levelPngAccepts(profile.gate, metrics, colors)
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
