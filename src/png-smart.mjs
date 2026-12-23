/**
 * Palette search shared by the browser and the Node benchmark.
 * Encoders are injected so this file does not load WASM or touch the UI.
 */

export function qualityAccepts(metrics) {
  if (!metrics || metrics.mae > 2 || metrics.edgeError > 12) return false
  if (metrics.alphaError != null && metrics.alphaError > 1) return false
  if (metrics.alphaEdgeError > 8) return false
  return true
}

/**
 * A later 192- or 128-color retry can stay inside the global MAE gate and
 * still hollow out faint strokes on a dark illustration. 100 lost stroke
 * pixels is above the illustrated icons that stayed intact, and below the
 * plan illustration whose subtitle broke into an outline.
 */
export function faintStrokeKeeps(source, candidate) {
  if (!source || !candidate || source.length !== candidate.length || source.length % 4 !== 0) return false
  let lost = 0
  for (let index = 0; index < source.length; index += 4) {
    if (source[index + 3] < 200) continue
    const sourceLum = 0.2126 * source[index] + 0.7152 * source[index + 1] + 0.0722 * source[index + 2]
    if (sourceLum < 8 || sourceLum > 40) continue
    const candidateLum = 0.2126 * candidate[index] + 0.7152 * candidate[index + 1] + 0.0722 * candidate[index + 2]
    if (sourceLum - candidateLum >= 6) lost += 1
    if (lost >= 100) return false
  }
  return true
}

/**
 * Last-resort 256-color palette. The strict MAE ≤ 2 gate rejects a textured
 * illustration the product should keep: the accepted sample is 238 colors at
 * MAE 2.93. Smaller palettes still use the strict gate.
 */
export function highColorAccepts(metrics) {
  if (!metrics || metrics.mae > 3 || metrics.edgeError > 12) return false
  if (metrics.alphaError != null && metrics.alphaError > 1) return false
  if (metrics.alphaEdgeError > 8) return false
  return true
}

/**
 * Photographic PNGs used to miss the strict palette gate and stay near the original size.
 * A high-color dithered palette may keep a little more error than MAE 3.
 */
export function photoAccepts(metrics) {
  if (!metrics || metrics.mae > 7 || metrics.edgeError > 18) return false
  if (metrics.alphaError != null && metrics.alphaError > 1.5) return false
  // Illustrated cutouts can keep a soft fringe. 12 was measured on a real
  // book-cover PNG whose 256-color encode stayed readable and far smaller.
  if (metrics.alphaEdgeError > 14) return false
  return true
}

export async function searchPhotoPalette({
  pixels,
  width,
  height,
  dither = 1,
  oxipngLevel = 2,
  colors = [256, 192, 160],
  quantize,
  optimise,
  compare,
}) {
  let best = null
  const attempts = []
  for (const count of colors) {
    const quantized = await quantize(pixels, width, height, count, dither)
    const metrics = await compare(pixels, quantized, width, height, false)
    const accepted = photoAccepts(metrics) || (count >= 192 && highColorAccepts(metrics))
    attempts.push({ colors: count, accepted, mae: metrics.mae, edge: metrics.edgeError })
    if (!accepted) continue
    const encoded = await optimise(quantized, width, height, oxipngLevel)
    best = preferCandidate(best, {
      size: encoded.size,
      bytes: encoded.bytes,
      metrics,
      colors: count,
      encodeMs: 0,
      accepted: true,
    })
  }
  return { output: best, attempts, qualityStatus: best ? 'ok' : 'unqualified' }
}

export function preferCandidate(current, next) {
  if (!current) return next
  const ratio = next.size / current.size
  if (ratio < 0.98) return next
  if (ratio > 1.02) return current
  if (next.metrics.edgeError + 0.25 < current.metrics.edgeError) return next
  if (current.metrics.edgeError + 0.25 < next.metrics.edgeError) return current
  if (next.metrics.ssim > current.metrics.ssim + 0.002) return next
  if (current.metrics.ssim > next.metrics.ssim + 0.002) return current
  const nextHot = next.metrics.blockHotRatio ?? 0
  const currentHot = current.metrics.blockHotRatio ?? 0
  if (nextHot + 0.02 < currentHot) return next
  if (currentHot + 0.02 < nextHot) return current
  const nextTime = next.encodeMs ?? 0
  const currentTime = current.encodeMs ?? 0
  if (nextTime + 5 < currentTime) return next
  if (currentTime + 5 < nextTime) return current
  return next.size <= current.size ? next : current
}

/**
 * Skip a larger palette only after a small one has already passed.
 * A 6-color pass skips larger palettes. An 8-color pass does not: dithering
 * can make 8 colors larger than 16. A 24-color pass also does not, because a
 * finer palette can be smaller.
 */
export function shouldSkipHigherColor(candidateColors, passes) {
  const accepted = passes.filter((item) => item.accepted)
  if (!accepted.length) return false
  const smallest = accepted.reduce((best, item) => (item.colors < best.colors ? item : best))
  if (candidateColors <= smallest.colors) return false
  // Only a 6-color pass is a safe reason to skip larger palettes. An 8-color
  // pass can still be larger than 16 when dithering dominates.
  return smallest.colors <= 6
}

export async function searchPngPhase2(options) {
  return runSearch({ ...options, revision: 'phase2' })
}

export async function searchPngCandidates(options) {
  return runSearch({ ...options, revision: options.revision || 'phase21' })
}

async function runSearch({
  pixels,
  width,
  height,
  extreme = false,
  budgetMs = 8000,
  revision = 'phase21',
  analyze,
  planFor,
  compare,
  quantize,
  optimise,
}) {
  const started = performance.now()
  const timedOut = () => performance.now() - started > budgetMs
  const analysis = await analyze(pixels, width, height)
  const plan = await planFor(analysis, extreme, revision)
  if (plan.preferLossless) {
    return {
      output: null,
      analysis,
      plan,
      attempts: [],
      quantizeCount: 0,
      oxipngCount: 0,
      quantizeMs: 0,
      compareMs: 0,
      oxipngMs: 0,
      skippedHigher: 0,
      timedOut: false,
      qualityStatus: 'lossless',
      totalMs: performance.now() - started,
      revision,
    }
  }
  const attempts = []
  const qualified = []
  const quantizeCache = new Map()
  const oxipngCache = new Map()
  let quantizeMs = 0
  let compareMs = 0
  let oxipngMs = 0
  let oxipngCount = 0
  let quantizeCount = 0
  let skippedHigher = 0
  let timedOutFlag = false

  async function quantizeOnce(colors) {
    if (quantizeCache.has(colors)) return quantizeCache.get(colors)
    const quantStart = performance.now()
    const quantized = await quantize(pixels, width, height, colors, plan.dither)
    quantizeMs += performance.now() - quantStart
    quantizeCount += 1
    quantizeCache.set(colors, quantized)
    return quantized
  }

  async function optimiseOnce(colors, level, quantized) {
    const key = `${colors}:${level}`
    if (oxipngCache.has(key)) return oxipngCache.get(key)
    const oxStart = performance.now()
    const encoded = await optimise(quantized, width, height, level)
    oxipngMs += performance.now() - oxStart
    oxipngCount += 1
    oxipngCache.set(key, encoded)
    return encoded
  }

  async function consider(colors) {
    if (timedOut()) {
      timedOutFlag = true
      return
    }
    if (revision !== 'phase2' && shouldSkipHigherColor(colors, attempts)) {
      skippedHigher += 1
      attempts.push({ colors, accepted: false, skipped: true, mae: null, edge: null, alpha: null, alphaEdge: null, ssim: null })
      return
    }
    const quantStart = quantizeMs
    const quantized = await quantizeOnce(colors)
    const thisQuantizeMs = quantizeMs - quantStart
    const compareStart = performance.now()
    const metrics = await compare(pixels, quantized, width, height, true)
    compareMs += performance.now() - compareStart
    const accepted = qualityAccepts(metrics)
    attempts.push({
      colors,
      accepted,
      skipped: false,
      mae: metrics.mae,
      edge: metrics.edgeError,
      alpha: metrics.alphaError,
      alphaEdge: metrics.alphaEdgeError,
      ssim: metrics.ssim,
      p95: metrics.p95Error,
      p99: metrics.p99Error,
      blockMaeMax: metrics.blockMaeMax ?? null,
      blockHotRatio: metrics.blockHotRatio ?? null,
    })
    if (!accepted || timedOut()) {
      if (timedOut()) timedOutFlag = true
      return
    }
    const oxStart = oxipngMs
    const fast = await optimiseOnce(colors, plan.fastLevel, quantized)
    qualified.push({
      colors,
      quantized,
      metrics,
      size: fast.size,
      bytes: fast.bytes,
      encodeMs: thisQuantizeMs + (oxipngMs - oxStart),
    })
  }

  for (const colors of plan.colors) {
    await consider(colors)
    if (timedOutFlag) break
  }

  if (revision !== 'phase2' && !timedOutFlag && analysis.colorEntropy < 0.35) {
    const bestSoFar = qualified.reduce((best, item) => (!best || item.size < best.size ? item : best), null)
    if (bestSoFar && bestSoFar.colors >= 48 && !quantizeCache.has(16)) {
      await consider(16)
    }
  }

  qualified.sort((left, right) => left.size - right.size)
  const finalists = qualified.slice(0, plan.maxFinalists)
  let best = null
  for (const item of finalists) {
    if (timedOut()) {
      timedOutFlag = true
      break
    }
    const oxStart = oxipngMs
    let finalBytes = item
    if (plan.fastLevel !== plan.oxipngLevel) {
      finalBytes = await optimiseOnce(item.colors, plan.oxipngLevel, item.quantized)
    }
    const compareStart = performance.now()
    const metrics = await compare(pixels, item.quantized, width, height, false)
    compareMs += performance.now() - compareStart
    if (!qualityAccepts(metrics)) continue
    best = preferCandidate(best, {
      size: finalBytes.size,
      bytes: finalBytes.bytes,
      metrics,
      colors: item.colors,
      encodeMs: item.encodeMs + (oxipngMs - oxStart),
    })
  }

  if (!best && !timedOutFlag && revision !== 'phase2') {
    for (const colors of [16, 32, 48, 64]) {
      if (quantizeCache.has(colors)) continue
      await consider(colors)
      if (qualified.some((item) => item.colors === colors)) break
    }
    qualified.sort((left, right) => left.size - right.size)
    for (const item of qualified.slice(0, plan.maxFinalists)) {
      if (best && item.size > best.size * 1.02) continue
      const oxStart = oxipngMs
      let finalBytes = item
      if (plan.fastLevel !== plan.oxipngLevel) finalBytes = await optimiseOnce(item.colors, plan.oxipngLevel, item.quantized)
      const compareStart = performance.now()
      const metrics = await compare(pixels, item.quantized, width, height, false)
      compareMs += performance.now() - compareStart
      if (!qualityAccepts(metrics)) continue
      best = preferCandidate(best, {
        size: finalBytes.size,
        bytes: finalBytes.bytes,
        metrics,
        colors: item.colors,
        encodeMs: item.encodeMs + (oxipngMs - oxStart),
      })
    }
  }

  let qualityStatus = best ? 'ok' : 'unqualified'
  if (best) best = { ...best, accepted: true }
  if (!best && !timedOutFlag && revision !== 'phase2') {
    const quantized = await quantizeOnce(256)
    const compareStart = performance.now()
    const metrics = await compare(pixels, quantized, width, height, false)
    compareMs += performance.now() - compareStart
    const accepted = qualityAccepts(metrics) || highColorAccepts(metrics)
    attempts.push({
      colors: 256,
      accepted,
      skipped: false,
      mae: metrics.mae,
      edge: metrics.edgeError,
      alpha: metrics.alphaError,
      alphaEdge: metrics.alphaEdgeError,
      ssim: metrics.ssim,
      p95: metrics.p95Error,
      p99: metrics.p99Error,
      blockMaeMax: metrics.blockMaeMax ?? null,
      blockHotRatio: metrics.blockHotRatio ?? null,
    })
    if (accepted) {
      const encoded = await optimiseOnce(256, plan.oxipngLevel, quantized)
      qualityStatus = 'ok'
      best = { size: encoded.size, bytes: encoded.bytes, metrics, colors: 256, encodeMs: 0, accepted: true }
    } else {
      qualityStatus = 'unqualified'
    }
  }
  if (timedOutFlag && !best) qualityStatus = 'timeout'

  return {
    output: best,
    analysis,
    plan,
    attempts,
    quantizeCount,
    oxipngCount,
    quantizeMs,
    compareMs,
    oxipngMs,
    skippedHigher,
    timedOut: timedOutFlag,
    qualityStatus,
    totalMs: performance.now() - started,
    revision,
  }
}
