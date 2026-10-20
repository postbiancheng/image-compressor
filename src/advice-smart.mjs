/** Same rules as the Rust advisor, so tests can check it without WASM. */
export function suggestAdvice(analysis) {
  const smooth = analysis.textureComplexity < 0.002 && analysis.edgeDensity < 0.002
  const textLike = analysis.edgeDensity >= 0.05 && analysis.colorEntropy < 0.2
  if (smooth) return { format: 'webp', quality: 75 }
  if (textLike) return { format: 'png', quality: 0 }
  return { format: 'jpeg', quality: 80 }
}

/** Attaches a suggestion only when the switch is on. The encoded bytes stay put. */
export async function attachAdvice(enabled, result, advise) {
  if (!enabled || !result) return result
  const advice = await advise()
  if (advice) result.qingyaAdvice = advice
  return result
}
