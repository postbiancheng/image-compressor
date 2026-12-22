import { encodeTimeoutMs, encoderLabel } from './codec-config.mjs'
import { isHardStopError } from './job-errors.mjs'
import { createWorkerJobClient } from './worker-job.mjs'

/**
 * Off-thread encoder. Timeout and cancellation terminate the worker.
 * Other worker failures still fall back to the main-thread WASM module.
 */
export function createEncoderClient({
  createWorker,
  loadWasmModule,
  scheduleTimeout = setTimeout,
  clearScheduledTimeout = clearTimeout,
}) {
  const jobs = createWorkerJobClient({
    createWorker,
    scheduleTimeout,
    clearScheduledTimeout,
    startupError: '编码器启动失败',
  })

  const encodeOffThread = (name, imageData, options, signal) => {
    const image = new Uint8Array(imageData.data)
    return jobs.post(
      { name, image, width: imageData.width, height: imageData.height, options },
      [image.buffer],
      {
        timeoutMs: encodeTimeoutMs(imageData.width, imageData.height),
        signal,
        timeoutMessage: '编码超时',
      },
    ).then((data) => data.bytes)
  }

  const wasmBlob = async (name, imageData, options, type, signal) => {
    try {
      return new Blob([await encodeOffThread(name, imageData, options, signal)], { type })
    } catch (error) {
      if (isHardStopError(error)) throw error
      const module = await loadWasmModule(name)
      if (!module?.encode) throw new Error(error?.message || `${encoderLabel(name)} WASM 编码器不可用`)
      return new Blob([module.encode(imageData.data, imageData.width, imageData.height, options)], { type })
    }
  }

  return { encodeOffThread, wasmBlob, terminate: jobs.terminate }
}
