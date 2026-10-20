/*
 * ImageQuant and OxiPNG run in this worker.
 * Their browser bundles assign self.onmessage the first time client mode runs.
 * Swallow that assignment so it cannot replace this worker's listener or answer
 * our messages with "Unknown message type".
 * The listener is registered before the codec import. A top-level await would
 * otherwise let the first postMessage arrive with nobody listening.
 */
Object.defineProperty(self, 'onmessage', {
  configurable: true,
  get() { return null },
  set() {},
})

const queue = []
let codecsPromise = null
let draining = false

function loadCodecs() {
  if (!codecsPromise) {
    codecsPromise = import('./index.mjs').catch((error) => {
      codecsPromise = null
      throw error
    })
  }
  return codecsPromise
}

function owned(view) {
  const copy = new Uint8Array(view.length)
  copy.set(view)
  return copy
}

async function handle(codecs, data) {
  const { id, op, image, width, height } = data || {}
  try {
    if (op === 'quantize') {
      const pixels = await codecs.quantizePng(
        { data: image, width, height },
        data.colors,
        data.dither,
      )
      const copy = owned(pixels)
      self.postMessage({ id, pixels: copy }, [copy.buffer])
      return
    }
    if (op === 'optimise') {
      const blob = await codecs.optimisePng(image, width, height, data.level)
      const bytes = owned(new Uint8Array(await blob.arrayBuffer()))
      self.postMessage({ id, bytes }, [bytes.buffer])
      return
    }
    if (op === 'encode') {
      const blob = await codecs.encodePng(
        { data: image, width, height },
        data.colors,
        data.dither,
        Boolean(data.extreme),
      )
      const bytes = owned(new Uint8Array(await blob.arrayBuffer()))
      self.postMessage({ id, bytes }, [bytes.buffer])
      return
    }
    self.postMessage({ id, error: '未知 PNG 操作' })
  } catch (error) {
    self.postMessage({ id, error: error && error.message ? error.message : 'PNG 处理失败' })
  }
}

async function drain() {
  if (draining) return
  draining = true
  try {
    const codecs = await loadCodecs()
    while (queue.length) {
      const data = queue.shift()
      await handle(codecs, data)
    }
  } catch (error) {
    const message = error && error.message ? error.message : 'PNG 编码器启动失败'
    while (queue.length) {
      const data = queue.shift()
      self.postMessage({ id: data && data.id, error: message })
    }
  } finally {
    draining = false
    if (queue.length) drain()
  }
}

self.addEventListener('message', (event) => {
  queue.push(event.data)
  drain()
})
