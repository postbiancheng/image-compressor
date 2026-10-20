import { encodeTimeoutMs, encoderLabel } from './codec-config.mjs'

/**
 * Off-thread encoder with a main-thread WASM fallback.
 * Timers are injectable so tests can fire the timeout without waiting.
 */
export function createEncoderClient({
  createWorker,
  loadWasmModule,
  scheduleTimeout = setTimeout,
  clearScheduledTimeout = clearTimeout,
}) {
  let encoderWorker = null
  let encoderRequestId = 0
  const encoderPending = new Map()

  const ensureEncoderWorker = () => {
    if (encoderWorker) return
    encoderWorker = createWorker()
    encoderWorker.onmessage = (event) => {
      const pending = encoderPending.get(event.data?.id)
      if (!pending) return
      encoderPending.delete(event.data.id)
      if (event.data.error) pending.reject(new Error(event.data.error))
      else pending.resolve(event.data.bytes)
    }
    encoderWorker.onerror = () => {
      encoderPending.forEach(({ reject: fail }) => fail(new Error('编码器启动失败')))
      encoderPending.clear()
      encoderWorker.terminate()
      encoderWorker = null
    }
  }

  const postToEncoder = (message, transfer, timeoutMs) => new Promise((resolve, reject) => {
    try {
      ensureEncoderWorker()
    } catch (error) {
      reject(error)
      return
    }
    const id = ++encoderRequestId
    const timer = scheduleTimeout(() => {
      if (!encoderPending.has(id)) return
      encoderPending.delete(id)
      reject(new Error('编码超时'))
      if (encoderWorker) {
        encoderWorker.terminate()
        encoderWorker = null
      }
    }, timeoutMs)
    const finish = (fn) => {
      clearScheduledTimeout(timer)
      fn()
    }
    encoderPending.set(id, {
      resolve: (value) => finish(() => resolve(value)),
      reject: (error) => finish(() => reject(error)),
    })
    try {
      encoderWorker.postMessage({ ...message, id }, transfer)
    } catch (error) {
      encoderPending.delete(id)
      clearScheduledTimeout(timer)
      reject(error)
    }
  })

  const encodeOffThread = (name, imageData, options) => {
    const image = new Uint8Array(imageData.data)
    return postToEncoder(
      { name, image, width: imageData.width, height: imageData.height, options },
      [image.buffer],
      encodeTimeoutMs(imageData.width, imageData.height),
    )
  }

  const wasmBlob = async (name, imageData, options, type) => {
    try {
      return new Blob([await encodeOffThread(name, imageData, options)], { type })
    } catch (error) {
      const module = await loadWasmModule(name)
      if (!module?.encode) throw new Error(error?.message || `${encoderLabel(name)} WASM 编码器不可用`)
      return new Blob([module.encode(imageData.data, imageData.width, imageData.height, options)], { type })
    }
  }

  return { encodeOffThread, wasmBlob }
}
