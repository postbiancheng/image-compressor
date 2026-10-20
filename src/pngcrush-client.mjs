import { pngcrushArgs, pngcrushTimeoutMs } from './codec-config.mjs'

/** One PNGCrush worker job. The browser wrapper supplies Worker and the asset URLs. */
export function runPngcrush(file, bruteForce = false, { Worker, urls, setTimeout, clearTimeout }) {
  return (async () => {
    const bytes = file instanceof Blob ? new Uint8Array(await file.arrayBuffer()) : file
    return new Promise((resolve, reject) => {
      const worker = new Worker(urls.worker)
      const finish = (callback) => {
        if (settled) return
        settled = true
        clearTimeout(timeout)
        worker.terminate()
        callback()
      }
      let settled = false
      const timeout = setTimeout(() => finish(() => reject(new Error('PNGCrush 处理超时'))), pngcrushTimeoutMs(bruteForce))
      worker.addEventListener('error', () => finish(() => reject(new Error('PNGCrush 处理失败'))))
      worker.addEventListener('message', (event) => {
        const data = event.data || {}
        if (data.type === 'resolved') finish(() => resolve(data.file))
        if (data.type === 'err' || data.type === 'rejected') finish(() => reject(new Error(data.message || 'PNGCrush 处理失败')))
      })
      worker.postMessage({
        type: 'run',
        file: bytes,
        wasmJSUrl: urls.module,
        wasmBinaryUrl: urls.binary,
        args: pngcrushArgs(bruteForce),
      }, bytes?.buffer ? [bytes.buffer] : [])
    })
  })()
}
