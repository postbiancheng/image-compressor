import { encodeTimeoutMs } from './codec-config.mjs'
import { createWorkerJobClient } from './worker-job.mjs'

function copyPixels(pixels) {
  return new Uint8Array(pixels)
}

/** halo-compress-core analyze / compare / plan on a worker. */
export function createCoreClient({
  createWorker,
  scheduleTimeout = setTimeout,
  clearScheduledTimeout = clearTimeout,
}) {
  const jobs = createWorkerJobClient({
    createWorker,
    scheduleTimeout,
    clearScheduledTimeout,
    startupError: '图像分析启动失败',
  })

  const call = (message, transfers, width, height, signal) => jobs.post(message, transfers, {
    timeoutMs: encodeTimeoutMs(width, height),
    signal,
    timeoutMessage: '图像分析超时',
  }).then((data) => data.result)

  return {
    coreAnalyze(pixels, width, height, signal) {
      const copy = copyPixels(pixels)
      return call({ op: 'analyze', pixels: copy, width, height }, [copy.buffer], width, height, signal)
    },
    coreCompare(original, candidate, width, height, fast, signal) {
      const source = copyPixels(original)
      const next = copyPixels(candidate)
      return call(
        { op: 'compare', original: source, candidate: next, width, height, fast },
        [source.buffer, next.buffer],
        width,
        height,
        signal,
      )
    },
    corePlan(analysis, extreme, signal) {
      return call({ op: 'plan', analysis, extreme }, [], analysis?.width || 1, analysis?.height || 1, signal)
    },
    coreJpegPlan(analysis, signal) {
      return call({ op: 'jpegPlan', analysis }, [], analysis?.width || 1, analysis?.height || 1, signal)
    },
    coreWebpPlan(analysis, signal) {
      return call({ op: 'webpPlan', analysis }, [], analysis?.width || 1, analysis?.height || 1, signal)
    },
    coreAvifPlan(analysis, signal) {
      return call({ op: 'avifPlan', analysis }, [], analysis?.width || 1, analysis?.height || 1, signal)
    },
    coreAdvise(analysis, signal) {
      return call({ op: 'advise', analysis }, [], analysis?.width || 1, analysis?.height || 1, signal)
    },
    terminate: jobs.terminate,
  }
}
