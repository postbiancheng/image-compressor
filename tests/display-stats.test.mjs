import assert from 'node:assert/strict'
import test from 'node:test'
import { batchSummaryLabel, formatBytes, formatElapsed, formatProgress, resultChangeClass, resultChangeLabel } from '../src/app/display-stats.mjs'

test('formatBytes keeps the original unit boundaries', () => {
  assert.equal(formatBytes(0), '0 B')
  assert.equal(formatBytes(1023), '1023 B')
  assert.equal(formatBytes(1024), '1.0 KB')
  assert.equal(formatBytes(10239), '10.0 KB')
  assert.equal(formatBytes(10240), '10 KB')
  assert.equal(formatBytes(1024 * 1024 - 1), '1024 KB')
  assert.equal(formatBytes(1024 * 1024), '1.00 MB')
  assert.equal(formatBytes(10 * 1024 * 1024 - 1), '10.00 MB')
  assert.equal(formatBytes(10 * 1024 * 1024), '10.0 MB')
})

test('progress text counts from one and switches elapsed formatting', () => {
  assert.equal(formatElapsed(0), '0.0')
  assert.equal(formatElapsed(9.94), '9.9')
  assert.equal(formatElapsed(10), '10')
  assert.equal(formatElapsed(10.6), '11')
  assert.equal(formatProgress({
    stageLabel: '',
    currentName: 'a.jpg',
    index: 0,
    totalFiles: 0,
    elapsed: 1.2,
  }), '正在压缩 a.jpg · 第 1/1 张 · 已用 1.2 秒')
  assert.equal(formatProgress({
    stageLabel: '正在编码',
    currentName: 'b.png',
    index: 2,
    totalFiles: 4,
    elapsed: 12.4,
  }), '正在编码 b.png · 第 3/4 张 · 已用 12 秒')
})

test('result labels match the file row, including an unchanged file', () => {
  assert.equal(resultChangeLabel(400, 1000), '节省 60%')
  assert.equal(resultChangeLabel(333, 1000), '节省 67%')
  assert.equal(resultChangeLabel(1000, 1000), '保持原图')
  assert.equal(resultChangeLabel(1500, 1000), '增大 50%')
  assert.equal(resultChangeClass(1000, 1000), 'saved')
  assert.equal(resultChangeClass(1001, 1000), 'increased')
  assert.equal(batchSummaryLabel(12), '共节省 12%')
  assert.equal(batchSummaryLabel(0), '处理完成')
  assert.equal(batchSummaryLabel(-3), '处理完成')
})
