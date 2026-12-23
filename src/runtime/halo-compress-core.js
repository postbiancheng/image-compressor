import { resolveHaloCompressWasmUrl } from './halo-compress-url.mjs'

const wasmModuleUrl = () => {
  const page = typeof window !== 'undefined' ? window.location.href : 'http://localhost/'
  return resolveHaloCompressWasmUrl(page)
}

let modulePromise = null

async function loadModule() {
  if (!modulePromise) {
    modulePromise = import(/* @vite-ignore */ wasmModuleUrl()).then(async (mod) => {
      await mod.default()
      return mod
    }).catch((error) => {
      modulePromise = null
      throw error
    })
  }
  return modulePromise
}

function plainAnalysis(view) {
  return {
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
}

/** Run a function with the loaded halo-compress-core module. */
async function withModule(run) {
  const mod = await loadModule()
  return run(mod)
}

export async function coreAnalyze(pixels, width, height) {
  const view = await withModule((mod) => mod.analyzeImage(pixels, width, height))
  try {
    return plainAnalysis(view)
  } finally {
    view.free?.()
  }
}

export async function coreCompare(original, candidate, width, height, fast) {
  const view = await withModule((mod) => mod.compareImages(original, candidate, width, height, fast))
  try {
    return {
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
  } finally {
    view.free?.()
  }
}

export async function corePlan(analysis, extreme) {
  const view = await withModule((mod) => mod.pngStrategy(
    analysis.width,
    analysis.height,
    analysis.colorCountEstimate,
    analysis.colorEntropy,
    analysis.edgeDensity,
    analysis.textureComplexity,
    analysis.gradientScore,
    analysis.hasTransparency,
    analysis.transparentRatio,
    analysis.semiTransparentRatio,
    analysis.sampledPixels,
    extreme,
  ))
  try {
    return {
      colors: [...view.colors],
      dither: view.dither,
      fastLevel: view.fastLevel,
      oxipngLevel: view.oxipngLevel,
      maxFinalists: view.maxFinalists,
      preferLossless: view.preferLossless,
    }
  } finally {
    view.free?.()
  }
}

export async function coreJpegPlan(analysis) {
  const view = await withModule((mod) => mod.jpegStrategy(
    analysis.width,
    analysis.height,
    analysis.colorCountEstimate,
    analysis.colorEntropy,
    analysis.edgeDensity,
    analysis.textureComplexity,
    analysis.gradientScore,
    analysis.hasTransparency,
    analysis.transparentRatio,
    analysis.semiTransparentRatio,
    analysis.sampledPixels,
  ))
  try {
    return { qualities: [...view.qualities] }
  } finally {
    view.free?.()
  }
}

function planFrom(view) {
  try {
    return { qualities: [...view.qualities] }
  } finally {
    view.free?.()
  }
}

export async function coreWebpPlan(analysis) {
  const view = await withModule((mod) => mod.webpStrategy(
    analysis.width, analysis.height, analysis.colorCountEstimate, analysis.colorEntropy,
    analysis.edgeDensity, analysis.textureComplexity, analysis.gradientScore,
    analysis.hasTransparency, analysis.transparentRatio, analysis.semiTransparentRatio, analysis.sampledPixels,
  ))
  return planFrom(view)
}

export async function coreAvifPlan(analysis) {
  const view = await withModule((mod) => mod.avifStrategy(
    analysis.width, analysis.height, analysis.colorCountEstimate, analysis.colorEntropy,
    analysis.edgeDensity, analysis.textureComplexity, analysis.gradientScore,
    analysis.hasTransparency, analysis.transparentRatio, analysis.semiTransparentRatio, analysis.sampledPixels,
  ))
  return planFrom(view)
}

export async function coreAdvise(analysis) {
  const view = await withModule((mod) => mod.compressionAdvice(
    analysis.width, analysis.height, analysis.colorCountEstimate, analysis.colorEntropy,
    analysis.edgeDensity, analysis.textureComplexity, analysis.gradientScore,
    analysis.hasTransparency, analysis.transparentRatio, analysis.semiTransparentRatio, analysis.sampledPixels,
  ))
  try {
    return { format: view.format, quality: view.quality }
  } finally {
    view.free?.()
  }
}

