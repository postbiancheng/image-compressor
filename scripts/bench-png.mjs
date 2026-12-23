import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import vm from 'node:vm'
import { searchPngCandidates, searchPngPhase2 } from '../src/compress/png-smart.mjs'

const require = createRequire(import.meta.url)
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const wasm = require(path.join(root, 'rust-core/pkg-node/qingya_core.js'))

function loadEmscripten(jsPath, wasmPath) {
  const dir = jsPath.slice(0, jsPath.lastIndexOf('/') + 1)
  const code = readFileSync(jsPath, 'utf8')
    .replaceAll('import.meta.url', JSON.stringify(`file://${jsPath}`))
    .replace('export default Module;', '')
    .replace('scriptDirectory=__dirname+"/"', `scriptDirectory=${JSON.stringify(dir)}`)
  const context = {
    console, WebAssembly, TextDecoder, TextEncoder, performance, URL, Buffer, process,
    require, __dirname: dir, module: { exports: {} }, location: { href: `file://${jsPath}` },
    Uint8Array, Uint8ClampedArray, Int8Array, ArrayBuffer, DataView,
  }
  context.self = context
  context.global = context
  vm.createContext(context)
  vm.runInContext(code, context, { filename: jsPath })
  return context.Module({ noInitialRun: true, wasmBinary: readFileSync(wasmPath) })
}

const codecRoot = path.join(root, 'node_modules/@squoosh-kit')
const imagequant = await loadEmscripten(
  path.join(codecRoot, 'imagequant/dist/wasm/imagequant/imagequant_node.js'),
  path.join(codecRoot, 'imagequant/dist/wasm/imagequant/imagequant_node.wasm'),
)
const oxipngGlue = await import(pathToFileURL(path.join(codecRoot, 'oxipng/dist/wasm/oxipng/squoosh_oxipng.js')).href)
await oxipngGlue.default(readFileSync(path.join(codecRoot, 'oxipng/dist/wasm/oxipng/squoosh_oxipng_bg.wasm')))

function plainAnalysis(view) {
  const value = {
    width: view.width,
    height: view.height,
    colorCountEstimate: view.colorCountEstimate,
    colorEntropy: view.colorEntropy,
    edgeDensity: view.edgeDensity,
    textureComplexity: view.textureComplexity,
    gradientScore: view.gradientScore,
    hasTransparency: view.hasTransparency,
    transparentRatio: view.transparentRatio,
    semiTransparentRatio: view.semiTransparentRatio,
    imageType: view.imageType,
    confidence: view.confidence,
    sampledPixels: view.sampledPixels,
  }
  view.free?.()
  return value
}

function plainMetrics(view) {
  const value = {
    ssim: view.ssim,
    mae: view.mae,
    mse: view.mse,
    rmse: view.rmse,
    p95Error: view.p95Error,
    p99Error: view.p99Error,
    edgeError: view.edgeError,
    alphaError: view.alphaError ?? null,
    alphaMax: view.alphaMax,
    alphaEdgeError: view.alphaEdgeError,
    blockSize: view.blockSize,
    blockMaeMax: view.blockMaeMax,
    blockHotRatio: view.blockHotRatio,
    accepted: view.accepted,
  }
  view.free?.()
  return value
}

function plainPlan(view) {
  const value = {
    colors: [...view.colors],
    dither: view.dither,
    fastLevel: view.fastLevel,
    oxipngLevel: view.oxipngLevel,
    maxFinalists: view.maxFinalists,
    preferLossless: view.preferLossless,
  }
  view.free?.()
  return value
}

const decode = (file) => {
  const result = spawnSync('python3', [path.join(root, 'scripts/decode-rgba.py'), file], { maxBuffer: 256 * 1024 * 1024 })
  if (result.status !== 0) throw new Error(result.stderr.toString() || `无法解码 ${file}`)
  const width = result.stdout.readUInt32LE(0)
  const height = result.stdout.readUInt32LE(4)
  return { width, height, pixels: Uint8Array.from(result.stdout.subarray(8)) }
}

async function quantize(pixels, width, height, colors, dither) {
  const result = imagequant.quantize(pixels, width, height, colors, dither)
  return new Uint8ClampedArray(result)
}

async function optimise(pixels, width, height, level) {
  const bytes = oxipngGlue.optimise(pixels, width, height, level, false)
  const copy = new Uint8Array(bytes)
  return { size: copy.byteLength, bytes: copy }
}

async function baseline(pixels, width, height) {
  const started = performance.now()
  let quantizeMs = 0
  let oxipngMs = 0
  let compareMs = 0
  let quantizeCount = 0
  let oxipngCount = 0
  let chosen = null
  for (const colors of [64, 16, 4]) {
    const quantStart = performance.now()
    const quantized = await quantize(pixels, width, height, colors, 1)
    quantizeMs += performance.now() - quantStart
    quantizeCount += 1
    const compareStart = performance.now()
    const metrics = plainMetrics(wasm.compareImages(pixels, quantized, width, height, true))
    compareMs += performance.now() - compareStart
    const oxStart = performance.now()
    const encoded = await optimise(quantized, width, height, 2)
    oxipngMs += performance.now() - oxStart
    oxipngCount += 1
    if (metrics.mae <= 2 && (!chosen || encoded.size < chosen.size)) {
      chosen = { ...encoded, metrics, colors }
    }
  }
  if (!chosen) {
    const quantized = await quantize(pixels, width, height, 256, 1)
    quantizeCount += 1
    const metrics = plainMetrics(wasm.compareImages(pixels, quantized, width, height, false))
    const encoded = await optimise(quantized, width, height, 2)
    oxipngCount += 1
    chosen = { ...encoded, metrics, colors: 256 }
  }
  return { ...chosen, quantizeMs, oxipngMs, compareMs, quantizeCount, oxipngCount, totalMs: performance.now() - started }
}

async function smart(pixels, width, height, extreme, revision) {
  const search = revision === 'phase2' ? searchPngPhase2 : searchPngCandidates
  return search({
    pixels,
    width,
    height,
    extreme,
    revision,
    budgetMs: extreme ? 20000 : 8000,
    analyze: async (data, imageWidth, imageHeight) => plainAnalysis(wasm.analyzeImage(data, imageWidth, imageHeight)),
    planFor: async (analysis, isExtreme, which) => {
      const strategy = which === 'phase2' ? wasm.pngStrategyPhase2 : wasm.pngStrategy
      return plainPlan(strategy(
        analysis.width, analysis.height, analysis.colorCountEstimate, analysis.colorEntropy,
        analysis.edgeDensity, analysis.textureComplexity, analysis.gradientScore,
        analysis.hasTransparency, analysis.transparentRatio, analysis.semiTransparentRatio,
        analysis.sampledPixels, isExtreme,
      ))
    },
    compare: async (original, candidate, imageWidth, imageHeight, fast) => plainMetrics(wasm.compareImages(original, candidate, imageWidth, imageHeight, fast)),
    quantize,
    optimise,
  })
}

function side(result, base) {
  return {
    size: result.output?.size ?? base.size,
    ms: result.totalMs,
    quantizeMs: result.quantizeMs,
    oxipngMs: result.oxipngMs,
    compareMs: result.compareMs,
    encodes: result.quantizeCount + result.oxipngCount,
    quantize: result.quantizeCount,
    oxipng: result.oxipngCount,
    fellBack: !result.output,
    colors: result.output?.colors ?? null,
    accepted: result.output?.accepted ?? false,
    qualityStatus: result.qualityStatus,
    skippedHigher: result.skippedHigher ?? 0,
    timedOut: result.timedOut ?? false,
    ssim: result.output?.metrics.ssim ?? null,
    mae: result.output?.metrics.mae ?? null,
    edge: result.output?.metrics.edgeError ?? null,
    alpha: result.output?.metrics.alphaError ?? null,
    alphaEdge: result.output?.metrics.alphaEdgeError ?? null,
    p95: result.output?.metrics.p95Error ?? null,
    p99: result.output?.metrics.p99Error ?? null,
    blockMaeMax: result.output?.metrics.blockMaeMax ?? null,
    blockHotRatio: result.output?.metrics.blockHotRatio ?? null,
    plan: result.plan.colors,
    attempts: result.attempts,
  }
}

const args = process.argv.slice(2)
const manifestFlag = args.indexOf('--manifest')
const jobs = manifestFlag >= 0
  ? JSON.parse(readFileSync(args[manifestFlag + 1], 'utf8'))
  : args.filter((arg) => !arg.startsWith('--')).map((file) => ({ file, category: 'unspecified', extreme: false }))
const summaries = []
for (const job of jobs) {
  const decoded = decode(job.file)
  const originalSize = spawnSync('stat', ['-f', '%z', job.file]).stdout.toString().trim()
  const base = await baseline(decoded.pixels, decoded.width, decoded.height)
  const phase2 = await smart(decoded.pixels, decoded.width, decoded.height, false, 'phase2')
  const phase21 = await smart(decoded.pixels, decoded.width, decoded.height, false, 'phase21')
  const row = {
    file: job.file,
    category: job.category,
    width: decoded.width,
    height: decoded.height,
    originalSize: Number(originalSize),
    a: {
      size: base.size,
      ms: base.totalMs,
      quantizeMs: base.quantizeMs,
      oxipngMs: base.oxipngMs,
      compareMs: base.compareMs,
      encodes: base.quantizeCount + base.oxipngCount,
      quantize: base.quantizeCount,
      oxipng: base.oxipngCount,
      ssim: base.metrics.ssim,
      mae: base.metrics.mae,
      edge: base.metrics.edgeError,
      alpha: base.metrics.alphaError,
      p95: base.metrics.p95Error,
      p99: base.metrics.p99Error,
      colors: base.colors,
    },
    b: side(phase2, base),
    c: side(phase21, base),
  }
  summaries.push(row)
  console.log(JSON.stringify({
    category: row.category,
    file: path.basename(row.file),
    a: row.a.size,
    b: row.b.size,
    c: row.c.size,
    aMs: Math.round(row.a.ms),
    bMs: Math.round(row.b.ms),
    cMs: Math.round(row.c.ms),
    status: row.c.qualityStatus,
  }))
}

mkdirSync(path.join(root, 'docs/archive'), { recursive: true })
const outFlag = args.indexOf('--out')
const outPath = outFlag >= 0 ? args[outFlag + 1] : path.join(root, 'docs/archive/phase-2.1-results.json')
writeFileSync(outPath, JSON.stringify(summaries, null, 2))
