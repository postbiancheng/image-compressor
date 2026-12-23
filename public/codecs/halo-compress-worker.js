import * as core from '../halo-compress-core/halo_compress_core.js'

let ready = null

function load() {
  if (!ready) {
    ready = core.default().then(() => core).catch((error) => {
      ready = null
      throw error
    })
  }
  return ready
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

function plainCompare(view) {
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
}

function plainPlan(view) {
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

function plainQualities(view) {
  try {
    return { qualities: [...view.qualities] }
  } finally {
    view.free?.()
  }
}

function strategyArgs(analysis) {
  return [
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
  ]
}

self.addEventListener('message', async (event) => {
  const message = event.data || {}
  const { id, op } = message
  try {
    const mod = await load()
    if (op === 'analyze') {
      const view = mod.analyzeImage(message.pixels, message.width, message.height)
      try {
        self.postMessage({ id, result: plainAnalysis(view) })
      } finally {
        view.free?.()
      }
      return
    }
    if (op === 'compare') {
      const view = mod.compareImages(message.original, message.candidate, message.width, message.height, message.fast)
      try {
        self.postMessage({ id, result: plainCompare(view) })
      } finally {
        view.free?.()
      }
      return
    }
    if (op === 'plan') {
      const view = mod.pngStrategy(...strategyArgs(message.analysis), message.extreme)
      self.postMessage({ id, result: plainPlan(view) })
      return
    }
    if (op === 'jpegPlan') {
      self.postMessage({ id, result: plainQualities(mod.jpegStrategy(...strategyArgs(message.analysis))) })
      return
    }
    if (op === 'webpPlan') {
      self.postMessage({ id, result: plainQualities(mod.webpStrategy(...strategyArgs(message.analysis))) })
      return
    }
    if (op === 'avifPlan') {
      self.postMessage({ id, result: plainQualities(mod.avifStrategy(...strategyArgs(message.analysis))) })
      return
    }
    if (op === 'advise') {
      const view = mod.compressionAdvice(...strategyArgs(message.analysis))
      try {
        self.postMessage({ id, result: { format: view.format, quality: view.quality } })
      } finally {
        view.free?.()
      }
      return
    }
    self.postMessage({ id, error: '未知分析操作' })
  } catch (error) {
    self.postMessage({ id, error: error && error.message ? error.message : '图像分析失败' })
  }
})
