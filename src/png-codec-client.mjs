import { encodeTimeoutMs } from './codec-config.mjs'
import { createWorkerJobClient } from './worker-job.mjs'

/** ImageQuant + OxiPNG on a worker. Timeout and cancellation terminate it. */
export function createPngCodecClient({
  createWorker,
  scheduleTimeout = setTimeout,
  clearScheduledTimeout = clearTimeout,
}) {
  const jobs = createWorkerJobClient({
    createWorker,
    scheduleTimeout,
    clearScheduledTimeout,
    startupError: 'PNG 编码器启动失败',
  })

  const send = (message, image, width, height, signal) => {
    const pixels = new Uint8Array(image)
    return jobs.post({ ...message, image: pixels }, [pixels.buffer], {
      timeoutMs: encodeTimeoutMs(width, height),
      signal,
      timeoutMessage: 'PNG 处理超时',
    })
  }

  return {
    async quantizePng(imageData, colors, dither, signal) {
      const data = await send(
        { op: 'quantize', width: imageData.width, height: imageData.height, colors, dither },
        imageData.data,
        imageData.width,
        imageData.height,
        signal,
      )
      return data.pixels
    },
    async optimisePng(pixels, width, height, level, signal) {
      const data = await send(
        { op: 'optimise', width, height, level },
        pixels,
        width,
        height,
        signal,
      )
      return new Blob([data.bytes], { type: 'image/png' })
    },
    async encodePng(imageData, colors, dither, extreme = false, signal) {
      const data = await send(
        { op: 'encode', width: imageData.width, height: imageData.height, colors, dither, extreme },
        imageData.data,
        imageData.width,
        imageData.height,
        signal,
      )
      return new Blob([data.bytes], { type: 'image/png' })
    },
    terminate: jobs.terminate,
  }
}
