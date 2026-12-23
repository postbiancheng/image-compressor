/**
 * WebP on the Phase 3A set, AVIF on one stratified slice of 24.
 * PIL cannot decode AVIF, so both formats are decoded with the decoder
 * already shipped beside the encoder. Browser decode is not this script.
 */
import { createRequire } from 'node:module'
import { readFileSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import vm from 'node:vm'
import { avifEncodeOptions, avifNearBaseline, searchAvifCandidates } from '../src/compress/avif-smart.mjs'
import { flattenOnWhite } from '../src/compress/jpeg-smart.mjs'
import { searchWebpCandidates, webpEncodeOptions, webpNearBaseline } from '../src/compress/webp-smart.mjs'

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..')
const require = createRequire(import.meta.url)

class ImageDataPoly {
  constructor(data, width, height) {
    this.data = data
    this.width = width
    this.height = height
  }
}

function load(jsPath, wasmPath) {
  const dir = jsPath.slice(0, jsPath.lastIndexOf('/') + 1)
  const code = readFileSync(jsPath, 'utf8').replaceAll('import.meta.url', JSON.stringify('file://' + jsPath)).replace('export default Module;', '')
  const context = {
    console, WebAssembly, TextDecoder, TextEncoder, performance, URL, Buffer, process, require,
    __dirname: dir, module: { exports: {} }, location: { href: 'file://' + jsPath },
    Uint8Array, Uint8ClampedArray, Int8Array, ArrayBuffer, DataView, ImageData: ImageDataPoly,
  }
  context.self = context
  context.global = context
  vm.createContext(context)
  vm.runInContext(code, context, { filename: jsPath })
  return context.Module({ noInitialRun: true, wasmBinary: readFileSync(wasmPath) })
}

function decodeFile(file) {
  const result = spawnSync('python3', [path.join(root, 'scripts/decode-rgba.py'), file], { maxBuffer: 256 * 1024 * 1024 })
  if (result.status) throw new Error(result.stderr.toString() || 'decode failed')
  return {
    w: result.stdout.readUInt32LE(0),
    h: result.stdout.readUInt32LE(4),
    pixels: flattenOnWhite(Uint8Array.from(result.stdout.subarray(8))),
  }
}

function snap(view) {
  const metrics = {
    ssim: view.ssim, mae: view.mae, edgeError: view.edgeError, p95Error: view.p95Error,
    p99Error: view.p99Error, blockMaeMax: view.blockMaeMax, blockHotRatio: view.blockHotRatio,
  }
  view.free()
  return metrics
}

function percentile(values, ratio) {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(sorted.length * ratio) - 1))] || 0
}

const corpus = JSON.parse(readFileSync(path.join(root, 'docs/archive/phase-3a-corpus.json'), 'utf8'))
  .filter((item) => !item.file.endsWith('sample-b.png'))
const webpEnc = await load(path.join(root, 'node_modules/@squoosh-kit/webp/dist/wasm/webp/webp_enc.js'), path.join(root, 'node_modules/@squoosh-kit/webp/dist/wasm/webp/webp_enc.wasm'))
const webpDec = await load(path.join(root, 'node_modules/@squoosh-kit/webp/dist/wasm/webp-dec/webp_dec.js'), path.join(root, 'node_modules/@squoosh-kit/webp/dist/wasm/webp-dec/webp_dec.wasm'))
const avifEnc = await load(path.join(root, 'node_modules/@squoosh-kit/avif/dist/wasm/avif-enc/avif_enc.js'), path.join(root, 'node_modules/@squoosh-kit/avif/dist/wasm/avif-enc/avif_enc.wasm'))
const avifDec = await load(path.join(root, 'node_modules/@squoosh-kit/avif/dist/wasm/avif-dec/avif_dec.js'), path.join(root, 'node_modules/@squoosh-kit/avif/dist/wasm/avif-dec/avif_dec.wasm'))
const wasm = require(path.join(root, 'rust-core/pkg-node/qingya_core.js'))

function analysisOf(pixels, width, height) {
  const view = wasm.analyzeImage(pixels, width, height)
  const analysis = {
    width: view.width, height: view.height, colorCountEstimate: view.colorCountEstimate,
    colorEntropy: view.colorEntropy, edgeDensity: view.edgeDensity, textureComplexity: view.textureComplexity,
    gradientScore: view.gradientScore, hasTransparency: false, transparentRatio: 0,
    semiTransparentRatio: 0, sampledPixels: view.sampledPixels,
  }
  view.free()
  return analysis
}

async function runFormat(jobs, label, qualities, encodeOptions, encoder, decoder, nearBaseline, planName, search) {
  const rows = []
  for (const [index, job] of jobs.entries()) {
    try {
      const source = decodeFile(job.file)
      if (source.w * source.h > 8_000_000) {
        rows.push({ file: job.file, category: job.category, skipped: 'too-large' })
        continue
      }
      const analysis = analysisOf(source.pixels, source.w, source.h)
      const cache = new Map()
      for (const quality of qualities) {
        const started = performance.now()
        const bytes = encoder.encode(source.pixels, source.w, source.h, encodeOptions(quality))
        const encodeMs = performance.now() - started
        const image = decoder.decode(bytes)
        if (!image?.data) throw new Error('decode failed')
        const metrics = snap(wasm.compareImages(source.pixels, Uint8Array.from(image.data), source.w, source.h, true))
        cache.set(quality, { size: bytes.length, metrics, encodeMs })
      }
      const result = await search({
        pixels: source.pixels, width: source.w, height: source.h,
        analyze: async () => analysis,
        planFor: async (value) => {
          const plan = wasm[planName](value.width, value.height, value.colorCountEstimate, value.colorEntropy, value.edgeDensity, value.textureComplexity, value.gradientScore, false, 0, 0, 0)
          const next = { qualities: [...plan.qualities] }
          plan.free?.()
          return next
        },
        compare: async (_pixels, decoded) => decoded,
        encode: async (quality) => ({ size: cache.get(quality).size, bytes: cache.get(quality).metrics }),
        decode: async (encoded) => encoded,
      })
      const baseline = qualities[0]
      const chosen = result.output.quality
      rows.push({
        file: job.file, category: job.category, predicted: result.plan.qualities[1] || baseline,
        chosen, encodeCount: result.encodeCount,
        sizeA: cache.get(baseline).size, sizeC: cache.get(chosen).size,
        timeA: cache.get(baseline).encodeMs,
        timeC: result.plan.qualities.slice(0, result.encodeCount).reduce((sum, quality) => sum + cache.get(quality).encodeMs, 0),
        ssimA: cache.get(baseline).metrics.ssim, ssimC: cache.get(chosen).metrics.ssim,
        fixed: Object.fromEntries([...cache].map(([quality, value]) => [quality, value.size])),
      })
      if ((index + 1) % 10 === 0 || label === 'avif') console.log(label, index + 1, path.basename(job.file), chosen, ((cache.get(chosen).size / cache.get(baseline).size - 1) * 100).toFixed(1) + '%')
    } catch (error) {
      rows.push({ file: job.file, category: job.category, error: String(error.message || error) })
      console.log(label, 'FAIL', path.basename(job.file), String(error.message || error).slice(0, 160))
    }
  }
  const ok = rows.filter((row) => row.sizeA)
  const sum = (fn) => ok.reduce((total, row) => total + fn(row), 0)
  const times = ok.map((row) => row.timeC)
  return {
    count: ok.length,
    failed: rows.length - ok.length,
    sizeVsBaseline: ok.length ? sum((row) => row.sizeC) / sum((row) => row.sizeA) - 1 : null,
    encodeCount: ok.length ? sum((row) => row.encodeCount) / ok.length : 0,
    timeA: ok.length ? sum((row) => row.timeA) / ok.length : 0,
    timeC: { mean: ok.length ? sum((row) => row.timeC) / ok.length : 0, median: percentile(times, 0.5), p95: percentile(times, 0.95) },
    ssimDrop: ok.length ? sum((row) => row.ssimA - row.ssimC) / ok.length : 0,
    larger: ok.filter((row) => row.sizeC > row.sizeA * 1.02).length,
    nearBaseline: nearBaseline.name,
    rows,
  }
}

function summarize(rows) {
  const ok = rows.filter((row) => row.sizeA)
  const sum = (fn) => ok.reduce((total, row) => total + fn(row), 0)
  const times = ok.map((row) => row.timeC)
  return {
    count: ok.length,
    failed: rows.length - ok.length,
    sizeVsBaseline: ok.length ? sum((row) => row.sizeC) / sum((row) => row.sizeA) - 1 : null,
    encodeCount: ok.length ? sum((row) => row.encodeCount) / ok.length : 0,
    timeA: ok.length ? sum((row) => row.timeA) / ok.length : 0,
    timeC: { mean: ok.length ? sum((row) => row.timeC) / ok.length : 0, median: percentile(times, 0.5), p95: percentile(times, 0.95) },
    ssimDrop: ok.length ? sum((row) => row.ssimA - row.ssimC) / ok.length : 0,
    larger: ok.filter((row) => row.sizeC > row.sizeA * 1.02).length,
    rows,
  }
}

const avifJobs = []
for (const category of ['cover', 'text', 'screenshot', 'illustration', 'transparent', 'gradient']) {
  avifJobs.push(...corpus.filter((item) => item.category === category).slice(0, 4))
}
if (process.argv.includes('--pad-avif')) {
  const existing = JSON.parse(readFileSync(path.join(root, 'docs/archive/phase-3b-results.json'), 'utf8'))
  const have = new Set(existing.avif.rows.map((row) => row.file))
  const pools = ['cover', 'text', 'screenshot', 'illustration', 'transparent'].map((category) => corpus.filter((item) => item.category === category && !have.has(item.file)))
  const jobs = []
  const need = Math.max(0, 24 - have.size)
  while (jobs.length < need) {
    let grew = false
    for (const pool of pools) {
      if (pool.length && jobs.length < need) {
        jobs.push(pool.shift())
        grew = true
      }
    }
    if (!grew) break
  }
  const added = await runFormat(jobs, 'avif', [50, 40, 60], avifEncodeOptions, avifEnc, avifDec, avifNearBaseline, 'avifStrategy', searchAvifCandidates)
  const avif = summarize([...existing.avif.rows, ...added.rows])
  const listed = JSON.parse(readFileSync(path.join(root, 'docs/archive/phase-3b-corpus.json'), 'utf8'))
  writeFileSync(path.join(root, 'docs/archive/phase-3b-results.json'), JSON.stringify({ ...existing, avif, note: 'AVIF is a 24-image slice. PIL cannot decode AVIF; this bench uses the decoder shipped with the existing encoder package.' }))
  writeFileSync(path.join(root, 'docs/archive/phase-3b-corpus.json'), JSON.stringify({ ...listed, avif: [...listed.avif, ...jobs] }, null, 2))
  console.log(JSON.stringify({ added: jobs.map((job) => path.basename(job.file)), count: avif.count, size: avif.sizeVsBaseline, enc: avif.encodeCount, timeA: avif.timeA, timeC: avif.timeC, ssim: avif.ssimDrop, larger: avif.larger }, null, 2))
} else {
const webp = await runFormat(corpus, 'webp', [85, 80, 75], webpEncodeOptions, webpEnc, webpDec, webpNearBaseline, 'webpStrategy', searchWebpCandidates)
const avif = await runFormat(avifJobs, 'avif', [50, 40, 60], avifEncodeOptions, avifEnc, avifDec, avifNearBaseline, 'avifStrategy', searchAvifCandidates)
const output = { webp, avif, note: 'AVIF is a 24-image slice. PIL cannot decode AVIF; this bench uses the decoder shipped with the existing encoder package.' }
writeFileSync(path.join(root, 'docs/archive/phase-3b-results.json'), JSON.stringify(output))
writeFileSync(path.join(root, 'docs/archive/phase-3b-corpus.json'), JSON.stringify({ webp: corpus.length, avif: avifJobs }, null, 2))
console.log(JSON.stringify({ webp: { count: webp.count, failed: webp.failed, size: webp.sizeVsBaseline, enc: webp.encodeCount, timeA: webp.timeA, timeC: webp.timeC.mean, ssim: webp.ssimDrop, larger: webp.larger }, avif: { count: avif.count, failed: avif.failed, size: avif.sizeVsBaseline, enc: avif.encodeCount, timeA: avif.timeA, timeC: avif.timeC.mean, ssim: avif.ssimDrop, larger: avif.larger } }, null, 2))
}
