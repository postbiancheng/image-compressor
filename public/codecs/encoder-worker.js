const codecUrls = {
  mozjpeg: new URL('./mozjpeg/mozjpeg_enc.js', import.meta.url).href,
  webp: new URL('./webp/webp_enc.js', import.meta.url).href,
  avif: new URL('./avif/avif_enc.js', import.meta.url).href,
}
const cache = new Map()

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

async function loadEncoder(name) {
  const url = codecUrls[name]
  if (!url) throw new Error('编码器不可用')
  if (!cache.has(name)) {
    const factory = await import(url)
    cache.set(name, factory.default())
  }
  return cache.get(name)
}

self.onmessage = async (event) => {
  const { id, kind, name, image, width, height, options, analyzerUrl } = event.data
  if (kind === 'analyze') {
    try {
      if (!self.__qingyaCore) {
        const mod = await import(analyzerUrl)
        await mod.default()
        self.__qingyaCore = mod
      }
      const view = self.__qingyaCore.analyzeImage(image, width, height)
      const analysis = plainAnalysis(view)
      if (view.free) view.free()
      self.postMessage({ id, analysis })
    } catch (error) {
      self.postMessage({ id, error: error && error.message ? error.message : '分析失败' })
    }
    return
  }
  try {
    const module = await loadEncoder(name)
    if (!module.encode) throw new Error('编码器不可用')
    const encoded = module.encode(image, width, height, options)
    const bytes = encoded instanceof Uint8Array ? new Uint8Array(encoded) : new Uint8Array(encoded)
    self.postMessage({ id, bytes }, [bytes.buffer])
  } catch (error) {
    self.postMessage({ id, error: error && error.message ? error.message : '编码失败' })
  }
}
