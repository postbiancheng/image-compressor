import { cancelledError } from './job-errors.mjs'

/**
 * One module worker, one in-flight job.
 * A timeout or abort terminates it; the next post creates a fresh worker.
 */
export function createWorkerJobClient({
  createWorker,
  scheduleTimeout = setTimeout,
  clearScheduledTimeout = clearTimeout,
  startupError = '处理失败',
}) {
  let worker = null
  let requestId = 0
  const pending = new Map()

  const cleanup = (entry) => {
    clearScheduledTimeout(entry.timer)
    entry.signal?.removeEventListener('abort', entry.onAbort)
  }

  const kill = (error) => {
    const instance = worker
    worker = null
    const waiting = [...pending.values()]
    pending.clear()
    for (const entry of waiting) {
      cleanup(entry)
      entry.reject(error)
    }
    instance?.terminate()
  }

  const ensure = () => {
    if (worker) return worker
    const instance = createWorker()
    worker = instance
    instance.onmessage = (event) => {
      const entry = pending.get(event.data?.id)
      if (!entry) return
      pending.delete(event.data.id)
      if (event.data?.error) entry.reject(new Error(event.data.error))
      else entry.resolve(event.data)
    }
    instance.onerror = () => {
      if (worker !== instance) return
      kill(new Error(startupError))
    }
    return instance
  }

  const post = (message, transfer = [], { timeoutMs = 60000, signal, timeoutMessage = '处理超时' } = {}) => new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(cancelledError())
      return
    }
    let instance
    try {
      instance = ensure()
    } catch (error) {
      reject(error)
      return
    }
    const id = ++requestId
    const entry = {
      signal,
      onAbort: null,
      timer: null,
      resolve: null,
      reject: null,
    }
    entry.timer = scheduleTimeout(() => {
      if (!pending.has(id)) return
      kill(new Error(timeoutMessage))
    }, timeoutMs)
    entry.onAbort = () => {
      if (!pending.has(id)) return
      kill(cancelledError())
    }
    entry.resolve = (value) => {
      cleanup(entry)
      resolve(value)
    }
    entry.reject = (error) => {
      cleanup(entry)
      reject(error)
    }
    pending.set(id, entry)
    signal?.addEventListener('abort', entry.onAbort, { once: true })
    try {
      instance.postMessage({ ...message, id }, transfer)
    } catch (error) {
      pending.delete(id)
      cleanup(entry)
      reject(error)
    }
  })

  return {
    post,
    terminate: () => kill(cancelledError()),
  }
}
