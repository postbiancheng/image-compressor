import assert from 'node:assert/strict'
import test from 'node:test'
import { createCoreClient } from '../src/runtime/core-client.mjs'
import { createPngCodecClient } from '../src/runtime/png-codec-client.mjs'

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

test('png quantize copies pixels and returns the worker palette', async () => {
  const workers = []
  const source = new Uint8Array([1, 2, 3, 4])
  const client = createPngCodecClient({
    createWorker() {
      const worker = fakeWorker()
      workers.push(worker)
      return worker
    },
  })
  const pending = client.quantizePng({ data: source, width: 1, height: 1 }, 16, 0.5)
  const worker = workers[0]
  assert.equal(worker.posted.message.op, 'quantize')
  assert.equal(worker.posted.message.colors, 16)
  assert.equal(worker.posted.message.dither, 0.5)
  assert.notEqual(worker.posted.message.image, source)
  assert.deepEqual([...worker.posted.message.image], [1, 2, 3, 4])
  worker.onmessage({ data: { id: worker.posted.message.id, pixels: new Uint8Array([9, 8, 7, 6]) } })
  assert.deepEqual([...(await pending)], [9, 8, 7, 6])
})

test('png optimise returns a png blob and a timeout kills the worker', async () => {
  const workers = []
  let timer
  const client = createPngCodecClient({
    createWorker() {
      const worker = fakeWorker()
      workers.push(worker)
      return worker
    },
    scheduleTimeout(fn) { timer = fn; return 1 },
    clearScheduledTimeout() {},
  })
  const pending = client.optimisePng(new Uint8Array(4), 1, 1, 3)
  const worker = workers[0]
  assert.equal(worker.posted.message.op, 'optimise')
  assert.equal(worker.posted.message.level, 3)
  worker.onmessage({ data: { id: worker.posted.message.id, bytes: new Uint8Array([137, 80, 78, 71]) } })
  const blob = await pending
  assert.equal(blob.type, 'image/png')
  assert.equal(blob.size, 4)

  const stalled = client.encodePng({ data: new Uint8Array(4), width: 1, height: 1 }, 32, 1, true)
  const assertion = assert.rejects(stalled, /PNG 处理超时/)
  timer()
  await assertion
  assert.equal(workers[0].terminated, true)
  assert.equal(workers[0].posted.message.extreme, true)

  const signal = new AbortController()
  const cancelled = client.optimisePng(new Uint8Array(4), 1, 1, 2, signal.signal)
  const cancelAssertion = assert.rejects(cancelled, (error) => error.name === 'AbortError')
  signal.abort()
  await cancelAssertion
  assert.equal(workers[1].terminated, true)
  assert.equal(workers.length, 2)
})

test('core compare posts both buffers and a timeout can be retried', async () => {
  const workers = []
  let timer
  const client = createCoreClient({
    createWorker() {
      const worker = fakeWorker()
      workers.push(worker)
      return worker
    },
    scheduleTimeout(fn) { timer = fn; return 1 },
    clearScheduledTimeout() {},
  })
  const pending = client.coreCompare(new Uint8Array([1, 2, 3, 4]), new Uint8Array([4, 3, 2, 1]), 1, 1, true)
  const worker = workers[0]
  assert.equal(worker.posted.message.op, 'compare')
  assert.equal(worker.posted.message.fast, true)
  assert.equal(worker.posted.transfer.length, 2)
  worker.onmessage({ data: { id: worker.posted.message.id, result: { ssim: 0.5, mae: 1 } } })
  assert.deepEqual(await pending, { ssim: 0.5, mae: 1 })

  const stalled = client.coreAnalyze(new Uint8Array(4), 1, 1)
  const assertion = assert.rejects(stalled, /图像分析超时/)
  timer()
  await assertion
  assert.equal(workers[0].terminated, true)
  assert.equal(workers[0].posted.message.op, 'analyze')
})
