import { createRequire } from 'node:module'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import path from 'node:path'
import vm from 'node:vm'
import { flattenOnWhite, jpegEncodeOptions, phase3aPlan, searchJpegCandidates, searchJpegPhase3a } from '../src/compress/jpeg-smart.mjs'

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..')
const require = createRequire(import.meta.url)
const picks = JSON.parse(readFileSync(process.argv[2] || '/tmp/photo-picks.json', 'utf8'))
const maxPixels = 16_000_000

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

const base = path.join(root, 'node_modules/@squoosh-kit/mozjpeg/dist/wasm/mozjpeg-enc')
const encoder = await loadEmscripten(path.join(base, 'mozjpeg_enc.js'), path.join(base, 'mozjpeg_enc.wasm'))
const wasm = require(path.join(root, 'rust-core/pkg-node/qingya_core.js'))
const work = mkdtempSync(path.join(tmpdir(), 'qy-photo-'))
const jpegFile = path.join(work, 't.jpg')

function decodePath(file) {
  const result = spawnSync('python3', [path.join(root, 'scripts/decode-rgba.py'), file], { maxBuffer: 512 * 1024 * 1024 })
  if (result.status) throw new Error(result.stderr.toString() || 'decode failed')
  return { w: result.stdout.readUInt32LE(0), h: result.stdout.readUInt32LE(4), pixels: Uint8Array.from(result.stdout.subarray(8)) }
}

function snap(view) {
  const metrics = {
    ssim: view.ssim, mae: view.mae, edgeError: view.edgeError, p95Error: view.p95Error,
    p99Error: view.p99Error, blockMaeMax: view.blockMaeMax, blockHotRatio: view.blockHotRatio,
  }
  view.free()
  return metrics
}

const rows = []
for (const job of picks) {
  const decoded = decodePath(job.file)
  if (decoded.w * decoded.h > maxPixels) {
    rows.push({ ...job, skipped: 'too-large', width: decoded.w, height: decoded.h })
    console.log('skip', job.scene, decoded.w, decoded.h)
    continue
  }
  const pixels = flattenOnWhite(decoded.pixels)
  const view = wasm.analyzeImage(pixels, decoded.w, decoded.h)
  const analysis = {
    width: view.width, height: view.height, colorCountEstimate: view.colorCountEstimate,
    colorEntropy: view.colorEntropy, edgeDensity: view.edgeDensity, textureComplexity: view.textureComplexity,
    gradientScore: view.gradientScore, hasTransparency: false, transparentRatio: 0, semiTransparentRatio: 0,
    sampledPixels: view.sampledPixels,
  }
  view.free()
  const cache = new Map()
  for (const quality of [85, 82, 80, 78]) {
    const samples = []
    let bytes = null
    for (let round = 0; round < 3; round += 1) {
      const started = performance.now()
      bytes = encoder.encode(pixels, decoded.w, decoded.h, jpegEncodeOptions(quality))
      samples.push(performance.now() - started)
    }
    samples.sort((a, b) => a - b)
    writeFileSync(jpegFile, bytes)
    const back = decodePath(jpegFile)
    const metrics = snap(wasm.compareImages(pixels, back.pixels, decoded.w, decoded.h, true))
    cache.set(quality, { size: bytes.length, metrics, encodeMs: samples[1] })
  }
  const options = {
    pixels, width: decoded.w, height: decoded.h,
    analyze: async () => analysis,
    compare: async (_pixels, decodedMetrics) => decodedMetrics,
    encode: async (quality) => ({ size: cache.get(quality).size, bytes: cache.get(quality).metrics }),
    decode: async (encoded) => encoded,
  }
  const phase3a = await searchJpegPhase3a({ ...options, planFor: async () => phase3aPlan(analysis) })
  const phase31 = await searchJpegCandidates({
    ...options,
    planFor: async (value) => {
      const plan = wasm.jpegStrategy(value.width, value.height, value.colorCountEstimate, value.colorEntropy, value.edgeDensity, value.textureComplexity, value.gradientScore, false, 0, 0, 0)
      const qualities = [...plan.qualities]
      plan.free?.()
      return { qualities }
    },
  })
  const row = {
    ...job, width: decoded.w, height: decoded.h,
    edge: analysis.edgeDensity, texture: analysis.textureComplexity, entropy: analysis.colorEntropy,
    predicted: phase31.plan.qualities.find((quality) => quality !== 85),
    phase3aQuality: phase3a.output.quality,
    chosen: phase31.output.quality,
    encodeCountC: phase31.encodeCount,
    third: phase31.encodeCount === 3,
    sizeA: cache.get(85).size,
    sizeB: cache.get(phase3a.output.quality).size,
    sizeC: cache.get(phase31.output.quality).size,
    timeA: cache.get(85).encodeMs,
    metricsA: cache.get(85).metrics,
    metricsC: cache.get(phase31.output.quality).metrics,
  }
  const old = phase3aPlan(analysis).qualities.slice(0, phase3a.encodeCount)
  const next = [85, row.predicted]
  if (row.third) next.push(row.predicted === 80 ? 82 : 80)
  row.timeB = old.reduce((sum, quality) => sum + cache.get(quality).encodeMs, 0)
  row.timeC = [...new Set(next)].reduce((sum, quality) => sum + cache.get(quality).encodeMs, 0)
  rows.push(row)
  console.log(job.scene, decoded.w + 'x' + decoded.h, 'pred', row.predicted, 'chosen', row.chosen, 'enc', row.encodeCountC, ((row.sizeC / row.sizeA - 1) * 100).toFixed(1) + '%')
}

const ok = rows.filter((row) => row.sizeA)
const sum = (fn) => ok.reduce((total, row) => total + fn(row), 0)
const output = {
  count: ok.length,
  skipped: rows.filter((row) => row.skipped).length,
  sizeVsA: sum((row) => row.sizeC) / sum((row) => row.sizeA) - 1,
  sizeVsB: sum((row) => row.sizeC) / sum((row) => row.sizeB) - 1,
  encodeCount: sum((row) => row.encodeCountC) / (ok.length || 1),
  timeA: sum((row) => row.timeA) / (ok.length || 1),
  timeC: sum((row) => row.timeC) / (ok.length || 1),
  larger: ok.filter((row) => row.sizeC > row.sizeA * 1.02).length,
  rows,
}
writeFileSync(process.argv[3] || path.join(root, 'docs/archive/phase-3a.1-photo-results.json'), JSON.stringify(output))
console.log(JSON.stringify({ count: output.count, sizeVsA: output.sizeVsA, encodeCount: output.encodeCount, timeA: output.timeA, timeC: output.timeC, larger: output.larger }, null, 2))
