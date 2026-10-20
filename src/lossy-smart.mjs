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
  analyze,
  planFor,
  nearBaseline,
  compare,
  encode,
  decode,
}) {
  const started = performance.now()
  const analysis = await analyze(pixels, width, height)
  const plan = await planFor(analysis)
  const qualities = []
  for (const quality of plan.qualities || []) {
    if (!qualities.includes(quality)) qualities.push(quality)
  }
  if (!qualities.length) throw new Error('empty quality plan')
  const baselineQuality = qualities[0]
  const state = { encodeMs: 0, decodeMs: 0, compareMs: 0, encodeCount: 0, decodeCount: 0, attempts: [] }
  const baseline = await measure(encode, decode, compare, pixels, width, height, state, baselineQuality, maxEncodes)
  let best = { ...baseline, accepted: true }
  state.attempts.push(attemptOf(baseline, true))
  const predicted = qualities.find((quality) => quality !== baselineQuality)
  const rescue = qualities.find((quality) => quality !== baselineQuality && quality !== predicted && quality > predicted)
  if (predicted && state.encodeCount < maxEncodes) {
    const candidate = await measure(encode, decode, compare, pixels, width, height, state, predicted, maxEncodes)
    const near = nearBaseline(candidate.metrics, baseline.metrics)
    const worthIt = candidate.size < baseline.size * 0.98
    state.attempts.push(attemptOf(candidate, near && worthIt))
    if (near && worthIt) best = candidate.size < best.size ? { ...candidate, accepted: true } : best
    else if (!near && rescue && state.encodeCount < maxEncodes) {
      const fallback = await measure(encode, decode, compare, pixels, width, height, state, rescue, maxEncodes)
      const fallbackNear = nearBaseline(fallback.metrics, baseline.metrics)
      const fallbackWorth = fallback.size < baseline.size * 0.98
      state.attempts.push(attemptOf(fallback, fallbackNear && fallbackWorth))
      if (fallbackNear && fallbackWorth && fallback.size < best.size) best = { ...fallback, accepted: true }
    }
  }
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
  return { quality, size: encoded.size, bytes: encoded.bytes, metrics, encodeMs }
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
