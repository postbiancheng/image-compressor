/**
 * JPEG search shared by the browser and the Node benchmark.
 * The encoder and decoder are injected. Q85 is always encoded first.
 */

export const JPEG_QUALITIES = [75, 78, 80, 82, 85]

export function jpegEncodeOptions(quality) {
  return {
    quality,
    baseline: false,
    arithmetic: false,
    progressive: true,
    optimize_coding: true,
    smoothing: 0,
    color_space: 3,
    quant_table: 3,
    trellis_multipass: true,
    trellis_opt_zero: true,
    trellis_opt_table: true,
    trellis_loops: 3,
    auto_subsample: true,
    chroma_subsample: 2,
    separate_chroma_quality: false,
    chroma_quality: quality,
  }
}

/**
 * Gates are the gap versus the Q85 encode, measured on the fixed-quality probe.
 * Q80 stayed within about 0.003 SSIM and 1.5 edge MAE of Q85 on text.
 * Q75 crossed 0.004 SSIM or 2 edge MAE on text and story pages.
 * These are not the PNG MAE ≤ 2 rule.
 */
export function jpegNearBaseline(candidate, baseline) {
  if (!candidate || !baseline) return false
  if (baseline.ssim - candidate.ssim > 0.004) return false
  if (candidate.edgeError - baseline.edgeError > 1.6) return false
  if (candidate.mae - baseline.mae > 0.35) return false
  if ((candidate.blockMaeMax ?? 0) - (baseline.blockMaeMax ?? 0) > 2.5) return false
  if ((candidate.blockHotRatio ?? 0) - (baseline.blockHotRatio ?? 0) > 0.04) return false
  return true
}

export function preferJpeg(current, next) {
  if (!current) return next
  const ratio = next.size / current.size
  if (ratio < 0.98) return next
  if (ratio > 1.02) return current
  if (next.metrics.ssim > current.metrics.ssim + 0.002) return next
  if (current.metrics.ssim > next.metrics.ssim + 0.002) return current
  if (next.metrics.edgeError + 0.25 < current.metrics.edgeError) return next
  if (current.metrics.edgeError + 0.25 < next.metrics.edgeError) return current
  const nextHot = next.metrics.blockHotRatio ?? 0
  const currentHot = current.metrics.blockHotRatio ?? 0
  if (nextHot + 0.02 < currentHot) return next
  if (currentHot + 0.02 < nextHot) return current
  if ((next.encodeMs ?? 0) + 5 < (current.encodeMs ?? 0)) return next
  if ((current.encodeMs ?? 0) + 5 < (next.encodeMs ?? 0)) return current
  return next.size <= current.size ? next : current
}

/** Frozen Phase 3A schedule, used only to replay that bench. */
export function phase3aPlan(analysis) {
  const smooth = analysis.textureComplexity < 0.008 && analysis.edgeDensity < 0.02
  return { qualities: smooth ? [85, 80, 78] : [85, 82, 80] }
}

export function flattenOnWhite(pixels) {
  const out = new Uint8Array(pixels.length)
  for (let index = 0; index < pixels.length; index += 4) {
    const alpha = pixels[index + 3] / 255
    out[index] = Math.round(pixels[index] * alpha + 255 * (1 - alpha))
    out[index + 1] = Math.round(pixels[index + 1] * alpha + 255 * (1 - alpha))
    out[index + 2] = Math.round(pixels[index + 2] * alpha + 255 * (1 - alpha))
    out[index + 3] = 255
  }
  return out
}

function orderQualities(plan) {
  const qualities = []
  for (const quality of plan?.qualities || []) {
    if (!qualities.includes(quality)) qualities.push(quality)
  }
  if (!qualities.includes(85)) qualities.unshift(85)
  return qualities
}

function attemptOf(record, accepted) {
  return {
    quality: record.quality,
    accepted,
    size: record.size,
    ssim: record.metrics.ssim,
    mae: record.metrics.mae,
    edge: record.metrics.edgeError,
    p95: record.metrics.p95Error,
    p99: record.metrics.p99Error,
    blockMaeMax: record.metrics.blockMaeMax,
    blockHotRatio: record.metrics.blockHotRatio,
  }
}

/**
 * Phase 3A search. Encodes 85 and then each lower quality until one misses
 * the gate. Kept so the 3A.1 bench can replay the old schedule.
 */
export async function searchJpegPhase3a(options) {
  const started = performance.now()
  const analysis = await options.analyze(options.pixels, options.width, options.height)
  const plan = await options.planFor(analysis)
  const qualities = orderQualities(plan).slice(0, options.maxEncodes || 3)
  const state = { encodeMs: 0, decodeMs: 0, compareMs: 0, encodeCount: 0, decodeCount: 0, attempts: [], baseline: null, best: null }
  for (const quality of qualities) {
    const record = await measureCandidate(options, state, quality)
    const accepted = quality === 85 || (state.baseline && jpegNearBaseline(record.metrics, state.baseline.metrics) && record.size < state.baseline.size * 0.98)
    state.attempts.push(attemptOf(record, accepted))
    if (quality === 85) {
      state.baseline = record
      state.best = { ...record, accepted: true }
      continue
    }
    if (!jpegNearBaseline(record.metrics, state.baseline.metrics)) break
    if (accepted) state.best = preferJpeg(state.best, { ...record, accepted: true })
  }
  return finishSearch(state, analysis, qualities, started)
}

/**
 * Phase 3A.1 search. Encodes Q85 and one predicted quality. A higher rescue
 * quality is encoded only when the prediction misses the quality gate.
 * A prediction that passes the gate but saves under 2% stops at Q85.
 */
export async function searchJpegCandidates({
  pixels,
  width,
  height,
  maxEncodes = 3,
  probeLower = false,
  analyze,
  planFor,
  compare,
  encode,
  decode,
}) {
  const started = performance.now()
  const encodeBudget = probeLower ? Math.max(maxEncodes, 4) : maxEncodes
  const options = { pixels, width, height, analyze, planFor, compare, encode, decode, maxEncodes: encodeBudget }
  const analysis = await analyze(pixels, width, height)
  const plan = await planFor(analysis)
  const qualities = orderQualities(plan)
  const state = { encodeMs: 0, decodeMs: 0, compareMs: 0, encodeCount: 0, decodeCount: 0, attempts: [], baseline: null, best: null }
  const baseline = await measureCandidate(options, state, 85)
  state.baseline = baseline
  state.best = { ...baseline, accepted: true }
  state.attempts.push(attemptOf(baseline, true))
  const predicted = qualities.find((quality) => quality !== 85)
  const rescue = qualities.find((quality) => quality !== 85 && quality !== predicted && quality > predicted)
  if (predicted && state.encodeCount < encodeBudget) {
    const candidate = await measureCandidate(options, state, predicted)
    const decision = await acceptLower(options, state, candidate, baseline)
    state.attempts.push(attemptOf(candidate, decision.accepted))
    if (decision.accepted) {
      state.best = preferJpeg(state.best, { ...candidate, accepted: true })
      const extra = predicted - 5
      if (probeLower && extra >= 70 && extra !== predicted && state.encodeCount < encodeBudget) {
        const lower = await measureCandidate(options, state, extra)
        const lowerDecision = await acceptLower(options, state, lower, baseline)
        state.attempts.push(attemptOf(lower, lowerDecision.accepted))
        if (lowerDecision.accepted) state.best = preferJpeg(state.best, { ...lower, accepted: true })
      }
    } else if (decision.missedGate && rescue && state.encodeCount < encodeBudget) {
      const fallback = await measureCandidate(options, state, rescue)
      const fallbackDecision = await acceptLower(options, state, fallback, baseline)
      state.attempts.push(attemptOf(fallback, fallbackDecision.accepted))
      if (fallbackDecision.accepted) state.best = preferJpeg(state.best, { ...fallback, accepted: true })
    }
  }
  return finishSearch(state, analysis, qualities, started)
}

/** Fast metrics screen the candidate. A keeper is checked again on every pixel. */
async function acceptLower(options, state, candidate, baseline) {
  const worthIt = candidate.size < baseline.size * 0.98
  const fastNear = jpegNearBaseline(candidate.metrics, baseline.metrics)
  if (!fastNear) return { accepted: false, missedGate: true }
  if (!worthIt) return { accepted: false, missedGate: false }
  const compareStart = performance.now()
  const full = await options.compare(options.pixels, candidate.decoded, options.width, options.height, false)
  state.compareMs += performance.now() - compareStart
  candidate.metrics = full
  const accepted = jpegNearBaseline(full, baseline.metrics)
  return { accepted, missedGate: !accepted }
}

async function measureCandidate(options, state, quality) {
  if (state.encodeCount >= (options.maxEncodes || 3)) throw new Error('jpeg encode budget exhausted')
  const encodeStart = performance.now()
  const encoded = await options.encode(quality)
  const encodeMs = performance.now() - encodeStart
  state.encodeMs += encodeMs
  state.encodeCount += 1
  const decodeStart = performance.now()
  const decoded = await options.decode(encoded.bytes)
  state.decodeMs += performance.now() - decodeStart
  state.decodeCount += 1
  const compareStart = performance.now()
  const metrics = await options.compare(options.pixels, decoded, options.width, options.height, true)
  state.compareMs += performance.now() - compareStart
  return { quality, size: encoded.size, bytes: encoded.bytes, metrics, encodeMs, decoded }
}

function finishSearch(state, analysis, qualities, started) {
  if (state.best) delete state.best.decoded
  return {
    output: state.best,
    analysis,
    plan: { qualities },
    attempts: state.attempts,
    encodeCount: state.encodeCount,
    decodeCount: state.decodeCount,
    encodeMs: state.encodeMs,
    decodeMs: state.decodeMs,
    compareMs: state.compareMs,
    totalMs: performance.now() - started,
    qualityStatus: state.best ? 'ok' : 'unqualified',
  }
}
