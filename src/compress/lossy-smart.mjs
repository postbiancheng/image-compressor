/**
 * Shared two-encode search for WebP and AVIF.
 * The first planned quality is the current product baseline and is always encoded.
 * A later higher quality is encoded only when the prediction misses the gate.
 */

export async function searchLossyCandidates({
  pixels,
  width,
  height,
  maxEncodes = 3,
  probeLower = false,
  minQuality = 70,
  analyze,
  planFor,
  nearBaseline,
  compare,
  encode,
  decode,
}) {
  const started = performance.now()
  const encodeBudget = probeLower ? Math.max(maxEncodes, 4) : maxEncodes
  const analysis = await analyze(pixels, width, height)
  const plan = await planFor(analysis)
  const qualities = []
  for (const quality of plan.qualities || []) {
    if (!qualities.includes(quality)) qualities.push(quality)
  }
  if (!qualities.length) throw new Error('empty quality plan')
  const baselineQuality = qualities[0]
  const state = { encodeMs: 0, decodeMs: 0, compareMs: 0, encodeCount: 0, decodeCount: 0, attempts: [] }
  const baseline = await measure(encode, decode, compare, pixels, width, height, state, baselineQuality, encodeBudget)
  let best = { ...baseline, accepted: true }
  state.attempts.push(attemptOf(baseline, true))
  const predicted = qualities.find((quality) => quality !== baselineQuality)
  const rescue = qualities.find((quality) => quality !== baselineQuality && quality !== predicted && quality > predicted)
  if (predicted && state.encodeCount < encodeBudget) {
    const candidate = await measure(encode, decode, compare, pixels, width, height, state, predicted, encodeBudget)
    const decision = await acceptLower(nearBaseline, compare, pixels, width, height, state, candidate, baseline)
    state.attempts.push(attemptOf(candidate, decision.accepted))
    if (decision.accepted && candidate.size < best.size) {
      best = { ...candidate, accepted: true }
      const extra = predicted - 5
      if (probeLower && extra >= minQuality && extra !== predicted && state.encodeCount < encodeBudget) {
        const lower = await measure(encode, decode, compare, pixels, width, height, state, extra, encodeBudget)
        const lowerDecision = await acceptLower(nearBaseline, compare, pixels, width, height, state, lower, baseline)
        state.attempts.push(attemptOf(lower, lowerDecision.accepted))
        if (lowerDecision.accepted && lower.size < best.size) best = { ...lower, accepted: true }
      }
    } else if (decision.missedGate && rescue && state.encodeCount < encodeBudget) {
      const fallback = await measure(encode, decode, compare, pixels, width, height, state, rescue, encodeBudget)
      const fallbackDecision = await acceptLower(nearBaseline, compare, pixels, width, height, state, fallback, baseline)
      state.attempts.push(attemptOf(fallback, fallbackDecision.accepted))
      if (fallbackDecision.accepted && fallback.size < best.size) best = { ...fallback, accepted: true }
    }
  }
  delete best.decoded
  return {
    output: best,
    analysis,
    plan: { qualities },
    attempts: state.attempts,
    encodeCount: state.encodeCount,
    decodeCount: state.decodeCount,
    encodeMs: state.encodeMs,
    decodeMs: state.decodeMs,
    compareMs: state.compareMs,
    totalMs: performance.now() - started,
  }
}

async function measure(encode, decode, compare, pixels, width, height, state, quality, maxEncodes) {
  if (state.encodeCount >= maxEncodes) throw new Error('encode budget exhausted')
  const encodeStart = performance.now()
  const encoded = await encode(quality)
  const encodeMs = performance.now() - encodeStart
  state.encodeMs += encodeMs
  state.encodeCount += 1
  const decodeStart = performance.now()
  const decoded = await decode(encoded.bytes)
  state.decodeMs += performance.now() - decodeStart
  state.decodeCount += 1
  const compareStart = performance.now()
  const metrics = await compare(pixels, decoded, width, height, true)
  state.compareMs += performance.now() - compareStart
  return { quality, size: encoded.size, bytes: encoded.bytes, metrics, encodeMs, decoded }
}

async function acceptLower(nearBaseline, compare, pixels, width, height, state, candidate, baseline) {
  const worthIt = candidate.size < baseline.size * 0.98
  const fastNear = nearBaseline(candidate.metrics, baseline.metrics)
  if (!fastNear) return { accepted: false, missedGate: true }
  if (!worthIt) return { accepted: false, missedGate: false }
  const compareStart = performance.now()
  const full = await compare(pixels, candidate.decoded, width, height, false)
  state.compareMs += performance.now() - compareStart
  candidate.metrics = full
  const accepted = nearBaseline(full, baseline.metrics)
  return { accepted, missedGate: !accepted }
}

function attemptOf(record, accepted) {
  return {
    quality: record.quality,
    accepted,
    size: record.size,
    ssim: record.metrics.ssim,
    mae: record.metrics.mae,
    edge: record.metrics.edgeError,
  }
}
