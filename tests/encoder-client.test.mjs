import assert from 'node:assert/strict'
import test from 'node:test'
import { createEncoderClient } from '../src/runtime/encoder-client.mjs'
import { runPngcrush } from '../src/runtime/pngcrush-client.mjs'
import { pngcrushArgs } from '../src/runtime/codec-config.mjs'

function fakeWorker() {
  return {
    onmessage: null,
    onerror: null,
    terminated: false,
    posted: null,
    postMessage(message, transfer) {
      this.posted = { message, transfer }
    },
    terminate() { this.terminated = true },
  }
}

test('the encoder worker result becomes a typed blob', async () => {
  const workers = []
  const client = createEncoderClient({
    createWorker() {
      const worker = fakeWorker()
      workers.push(worker)
      return worker
    },
    loadWasmModule: async () => { throw new Error('fallback should not run') },
  })
  const pending = client.wasmBlob('webp', { data: new Uint8Array([1, 2, 3, 4]), width: 1, height: 1 }, { quality: 80 }, 'image/webp')
  const worker = workers[0]
  assert.equal(worker.posted.message.name, 'webp')
  assert.deepEqual(worker.posted.message.options, { quality: 80 })
  assert.equal(worker.posted.message.width, 1)
  worker.onmessage({ data: { id: worker.posted.message.id, bytes: new Uint8Array([7, 8]) } })
  const blob = await pending
  assert.equal(blob.type, 'image/webp')
  assert.equal(blob.size, 2)
  assert.equal(workers.length, 1)
})

test('a worker encode error falls back to the main-thread module', async () => {
  const workers = []
  const seen = []
  const client = createEncoderClient({
    createWorker() {
      const worker = fakeWorker()
      workers.push(worker)
      return worker
    },
    loadWasmModule: async (name) => {
      seen.push(name)
      return { encode: () => new Uint8Array([4, 5, 6]) }
    },
  })
  const pending = client.wasmBlob('mozjpeg', { data: new Uint8Array([1, 2, 3, 4]), width: 2, height: 2 }, { quality: 85 }, 'image/jpeg')
  const worker = workers[0]
  worker.onmessage({ data: { id: worker.posted.message.id, error: '编码失败' } })
  const blob = await pending
  assert.deepEqual(seen, ['mozjpeg'])
  assert.equal(blob.type, 'image/jpeg')
  assert.equal(blob.size, 3)
})

test('a missing fallback encoder keeps the worker error', async () => {
  const workers = []
  const client = createEncoderClient({
    createWorker() {
      const worker = fakeWorker()
      workers.push(worker)
      return worker
    },
    loadWasmModule: async () => ({}),
  })
  const pending = client.wasmBlob('avif', { data: new Uint8Array(4), width: 1, height: 1 }, {}, 'image/avif')
  workers[0].onmessage({ data: { id: workers[0].posted.message.id, error: '编码失败' } })
  await assert.rejects(pending, /编码失败/)
})

test('an encode timeout terminates the worker and does not encode on the main thread', async () => {
  const workers = []
  let timer
  let loads = 0
  const client = createEncoderClient({
    createWorker() {
      const worker = fakeWorker()
      workers.push(worker)
      return worker
    },
    loadWasmModule: async () => { loads += 1; return { encode: () => new Uint8Array([9]) } },
    scheduleTimeout(fn) { timer = fn; return 1 },
    clearScheduledTimeout() {},
  })
  const pending = client.wasmBlob('mozjpeg', { data: new Uint8Array(4), width: 1, height: 1 }, {}, 'image/jpeg')
  const assertion = assert.rejects(pending, /编码超时/)
  timer()
  await assertion
  assert.equal(workers[0].terminated, true)
  assert.equal(loads, 0)
  assert.equal(workers.length, 1)

  const again = client.encodeOffThread('mozjpeg', { data: new Uint8Array(4), width: 1, height: 1 }, {})
  assert.equal(workers.length, 2)
  assert.equal(workers[1].terminated, false)
  workers[1].onmessage({ data: { id: workers[1].posted.message.id, bytes: new Uint8Array([1]) } })
  assert.equal((await again).length, 1)
})

test('cancelling an encode terminates the worker', async () => {
  const workers = []
  const client = createEncoderClient({
    createWorker() {
      const worker = fakeWorker()
      workers.push(worker)
      return worker
    },
    loadWasmModule: async () => { throw new Error('fallback should not run') },
  })
  const signal = new AbortController()
  const pending = client.encodeOffThread('webp', { data: new Uint8Array(4), width: 1, height: 1 }, {}, signal.signal)
  const assertion = assert.rejects(pending, (error) => error.name === 'AbortError')
  signal.abort()
  await assertion
  assert.equal(workers[0].terminated, true)
})

test('pngcrush posts the fast args and resolves once', async () => {
  const hooks = {}
  class Worker {
    constructor(url) {
      this.url = url
      this.listeners = {}
      hooks.worker = this
    }
    addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn) }
    postMessage(data, transfer) { this.posted = { data, transfer } }
    terminate() { this.terminated = true }
    emit(type, event) { for (const fn of this.listeners[type] || []) fn(event) }
  }
  const timeout = {}
  const pending = runPngcrush(new Uint8Array([1, 2, 3, 4]), false, {
    Worker,
    urls: { worker: 'worker.js', module: 'pngcrush.js', binary: 'pngcrush.wasm' },
    setTimeout(fn, ms) { timeout.fn = fn; timeout.ms = ms; return 7 },
    clearTimeout(id) { timeout.cleared = id },
  })
  assert.equal(hooks.worker.url, 'worker.js')
  assert.deepEqual(hooks.worker.posted.data.args, pngcrushArgs(false))
  assert.equal(hooks.worker.posted.data.wasmBinaryUrl, 'pngcrush.wasm')
  assert.equal(timeout.ms, 20000)
  hooks.worker.emit('message', { data: { type: 'resolved', file: 'smaller' } })
  hooks.worker.emit('message', { data: { type: 'resolved', file: 'again' } })
  assert.equal(await pending, 'smaller')
  assert.equal(hooks.worker.terminated, true)
  assert.equal(timeout.cleared, 7)
})

test('pngcrush brute force times out with the long budget', async () => {
  class Worker {
    constructor() { this.listeners = {} }
    addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn) }
    postMessage(data) { this.args = data.args }
    terminate() {}
  }
  let timer
  const pending = runPngcrush(new Blob([new Uint8Array([9])]), true, {
    Worker,
    urls: { worker: 'w', module: 'm', binary: 'b' },
    setTimeout(fn, ms) { timer = { fn, ms }; return 1 },
    clearTimeout() {},
  })
  for (let attempt = 0; attempt < 20 && !timer; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 0))
  }
  assert.equal(timer.ms, 120000)
  const assertion = assert.rejects(pending, /PNGCrush 处理超时/)
  timer.fn()
  await assertion
})
