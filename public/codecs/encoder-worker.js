const codecUrls = {
  mozjpeg: new URL('./mozjpeg/mozjpeg_enc.js', import.meta.url).href,
  webp: new URL('./webp/webp_enc.js', import.meta.url).href,
  avif: new URL('./avif/avif_enc.js', import.meta.url).href,
}
const cache = new Map()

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
  const { id, name, image, width, height, options } = event.data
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
