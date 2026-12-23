/**
 * Phase 3A.1 bench.
 * Quality numbers for the original set come from the Phase 3A encodes.
 * Encode time is measured again, three rounds, and the median is kept.
 * Group A is one Q85 encode. Group B replays the Phase 3A schedule.
 * Group C is the two-encode predictor.
 */
import { createRequire } from 'node:module'
import { readFileSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import vm from 'node:vm'
import { flattenOnWhite, jpegEncodeOptions, phase3aPlan, searchJpegCandidates, searchJpegPhase3a } from '../src/compress/jpeg-smart.mjs'

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..')
const require = createRequire(import.meta.url)
const rounds = 3

function loadEmscripten(jsPath, wasmPath) {
  const dir = jsPath.slice(0, jsPath.lastIndexOf('/') + 1)
  const code = readFileSync(jsPath, 'utf8').replaceAll('import.meta.url', JSON.stringify('file://' + jsPath)).replace('export default Module;', '')
  const context = {
    console, WebAssembly, TextDecoder, TextEncoder, performance, URL, Buffer, process, require,
    __dirname: dir, module: { exports: {} }, location: { href: 'file://' + jsPath },
    Uint8Array, Uint8ClampedArray, Int8Array, ArrayBuffer, DataView,
  }
  context.self = context
  context.global = context
  vm.createContext(context)
  vm.runInContext(code, context, { filename: jsPath })
  return context.Module({ noInitialRun: true, wasmBinary: readFileSync(wasmPath) })
}

function percentile(values, ratio) {
  if (!values.length) return 0
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(sorted.length * ratio) - 1))]
}

function mean(values) {
  return values.reduce((sum, value) => sum + value, 0) / (values.length || 1)
}

function metricsOf(fixed) {
  return {
    ssim: fixed.ssim, mae: fixed.mae, edgeError: fixed.edgeError,
    p95Error: fixed.p95Error, p99Error: fixed.p99Error,
    blockMaeMax: fixed.blockMaeMax, blockHotRatio: fixed.blockHotRatio,
  }
}

const previous = JSON.parse(readFileSync(path.join(root, 'docs/archive/phase-3a-results.json'), 'utf8'))
const baseDir = path.join(root, 'node_modules/@squoosh-kit/mozjpeg/dist/wasm/mozjpeg-enc')
const encoder = await loadEmscripten(path.join(baseDir, 'mozjpeg_enc.js'), path.join(baseDir, 'mozjpeg_enc.wasm'))
const wasm = require(path.join(root, 'rust-core/pkg-node/qingya_core.js'))
const rows = []

for (const [index, source] of previous.rows.entries()) {
  if (!source.fixed) {
    rows.push(source)
    continue
  }
  const analysis = {
    width: source.width, height: source.height,
    colorCountEstimate: 0, colorEntropy: source.entropy, edgeDensity: source.edge,
    textureComplexity: source.texture, gradientScore: 0, hasTransparency: false,
    transparentRatio: 0, semiTransparentRatio: 0, sampledPixels: 0,
  }
  const searchOptions = (planFor) => ({
    pixels: new Uint8Array(16), width: source.width, height: source.height, analysis,
    analyze: async () => analysis,
    planFor,
    compare: async (_pixels, decoded) => decoded,
    encode: async (quality) => ({ size: source.fixed[quality].size, bytes: metricsOf(source.fixed[quality]) }),
    decode: async (encoded) => encoded,
  })
  const phase3a = await searchJpegPhase3a({ ...searchOptions(async () => phase3aPlan(analysis)), planFor: async () => phase3aPlan(analysis) })
  const phase31 = await searchJpegCandidates({
    ...searchOptions(async (value) => {
      const plan = wasm.jpegStrategy(value.width, value.height, value.colorCountEstimate, value.colorEntropy, value.edgeDensity, value.textureComplexity, value.gradientScore, false, 0, 0, 0)
      const qualities = [...plan.qualities]
      plan.free?.()
      return { qualities }
    }),
  })
  const predicted = phase31.plan.qualities.find((quality) => quality !== 85)
  rows.push({
    file: source.file,
    category: source.category,
    width: source.width,
    height: source.height,
    edge: source.edge,
    entropy: source.entropy,
    texture: source.texture,
    duplicate: source.file.endsWith('sample-b.png'),
    phase3aQuality: phase3a.output.quality,
    predicted,
    chosen: phase31.output.quality,
    encodeCountB: phase3a.encodeCount,
    encodeCountC: phase31.encodeCount,
    decodeCountC: phase31.decodeCount,
    third: phase31.encodeCount === 3,
    attempts: phase31.attempts,
    sizeA: source.fixed[85].size,
    sizeB: source.fixed[phase3a.output.quality].size,
    sizeC: source.fixed[phase31.output.quality].size,
    metricsA: metricsOf(source.fixed[85]),
    metricsB: metricsOf(source.fixed[phase3a.output.quality]),
    metricsC: metricsOf(source.fixed[phase31.output.quality]),
    encodeMs: {},
  })
  if ((index + 1) % 20 === 0) console.log('planned', index + 1)
}

function decodeFile(file) {
  const result = spawnSync('python3', [path.join(root, 'scripts/decode-rgba.py'), file], { maxBuffer: 256 * 1024 * 1024 })
  if (result.status) throw new Error(result.stderr.toString() || 'decode failed')
  return {
    w: result.stdout.readUInt32LE(0),
    h: result.stdout.readUInt32LE(4),
    pixels: Uint8Array.from(result.stdout.subarray(8)),
  }
}

console.log('timing encodes')
for (const row of rows) {
  if (!row.sizeA) continue
  const decoded = decodeFile(row.file)
  const pixels = flattenOnWhite(decoded.pixels)
  const oldPlan = phase3aPlan({ textureComplexity: row.texture, edgeDensity: row.edge }).qualities.slice(0, row.encodeCountB)
  const nextPlan = [85, row.predicted]
  if (row.third) nextPlan.push(row.predicted === 80 ? 82 : 80)
  row.timedQualities = { b: oldPlan, c: [...new Set(nextPlan)] }
  const needed = new Set([...oldPlan, ...row.timedQualities.c])
  for (const quality of needed) {
    const samples = []
    for (let round = 0; round < rounds; round += 1) {
      const started = performance.now()
      encoder.encode(pixels, decoded.w, decoded.h, jpegEncodeOptions(quality))
      samples.push(performance.now() - started)
    }
    samples.sort((a, b) => a - b)
    row.encodeMs[quality] = samples[Math.floor(samples.length / 2)]
  }
  console.log('timed', path.basename(row.file), Object.entries(row.encodeMs).map(([quality, ms]) => quality + ':' + ms.toFixed(0)).join(' '))
}

function timeFor(row, qualities) {
  return qualities.reduce((sum, quality) => sum + (row.encodeMs[quality] || 0), 0)
}

for (const row of rows) {
  if (!row.sizeA) continue
  row.timeA = row.encodeMs[85]
  row.timeB = timeFor(row, row.timedQualities.b)
  row.timeC = timeFor(row, row.timedQualities.c)
}

const comparable = rows.filter((row) => row.sizeA && !row.duplicate)
function summarize(items, pick) {
  const values = items.map(pick)
  return { mean: mean(values), median: percentile(values, 0.5), p95: percentile(values, 0.95), p99: percentile(values, 0.99) }
}
const total = (pick) => comparable.reduce((sum, row) => sum + pick(row), 0)
const byCategory = {}
for (const row of comparable) {
  const bucket = byCategory[row.category] || (byCategory[row.category] = { count: 0, a: 0, b: 0, c: 0 })
  bucket.count += 1
  bucket.a += row.sizeA
  bucket.b += row.sizeB
  bucket.c += row.sizeC
}
const output = {
  rounds,
  count: comparable.length,
  duplicateExcluded: rows.filter((row) => row.duplicate).length,
  totals: {
    a: total((row) => row.sizeA),
    b: total((row) => row.sizeB),
    c: total((row) => row.sizeC),
  },
  categories: byCategory,
  timeA: summarize(comparable, (row) => row.timeA),
  timeB: summarize(comparable, (row) => row.timeB),
  timeC: summarize(comparable, (row) => row.timeC),
  encodeCountB: mean(comparable.map((row) => row.encodeCountB)),
  encodeCountC: mean(comparable.map((row) => row.encodeCountC)),
  predictions: {
    q78: comparable.filter((row) => row.predicted === 78).length,
    q80: comparable.filter((row) => row.predicted === 80).length,
    q82: comparable.filter((row) => row.predicted === 82).length,
  },
  twoEncode: comparable.filter((row) => row.encodeCountC === 2).length,
  thirdEncode: comparable.filter((row) => row.third).length,
  kept85: comparable.filter((row) => row.chosen === 85).length,
  predictionMiss: comparable.filter((row) => row.predicted !== row.chosen).length,
  largerThanA: comparable.filter((row) => row.sizeC > row.sizeA * 1.02).length,
  largerThanB: comparable.filter((row) => row.sizeC > row.sizeB * 1.02).length,
  rows,
}
writeFileSync(path.join(root, 'docs/archive/phase-3a.1-results.json'), JSON.stringify(output))
console.log(JSON.stringify({
  count: output.count,
  cVsA: output.totals.c / output.totals.a - 1,
  bVsA: output.totals.b / output.totals.a - 1,
  cVsB: output.totals.c / output.totals.b - 1,
  encodeCountC: output.encodeCountC,
  timeA: output.timeA,
  timeC: output.timeC,
  predictions: output.predictions,
  thirdEncode: output.thirdEncode,
  largerThanA: output.largerThanA,
}, null, 2))
