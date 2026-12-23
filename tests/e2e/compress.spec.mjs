import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test } from '@playwright/test'
import JSZip from 'jszip'
import { noisyPng } from './raw-png.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const fixtures = join(here, 'fixtures')
const golden = JSON.parse(readFileSync(join(here, 'standard-sha256.json'), 'utf8'))
const bigPngPath = join(tmpdir(), 'halo-compress-responsive.png')

const batch = [
  { path: 'photo.png', label: 'photo.png', out: 'photo.png', kind: 'png', shrink: 0.1 },
  { path: 'flat.png', label: 'flat.png', out: 'flat.png', kind: 'png', shrink: 0.5 },
  { path: 'alpha.png', label: 'alpha.png', out: 'alpha.png', kind: 'png', shrink: 0.15, alpha: true },
  { path: 'hq.jpg', label: 'hq.jpg', out: 'hq.jpg', kind: 'jpeg', shrink: 0.05 },
  { path: 'graphic.webp', label: 'graphic.webp', out: 'graphic.webp', kind: 'webp', shrink: 0.2 },
  { path: 'icon.svg', label: 'icon.svg', out: 'icon.svg', kind: 'svg', shrink: 0.1 },
  { path: 'anim.gif', label: 'anim.gif', out: 'anim.jpg', kind: 'jpeg' },
  { path: 'same-name/a/dup.png', label: 'dup.png', out: 'dup.png', kind: 'png', shrink: 0.15 },
  { path: 'same-name/b/dup.png', label: 'dup.png', out: 'dup-2.png', kind: 'png', shrink: 0.15 },
]

const mimeFor = {
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  svg: 'image/svg+xml',
}

function sniff(bytes) {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpeg'
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'png'
  if (bytes.length >= 6 && bytes.subarray(0, 6).toString('ascii').startsWith('GIF8')) return 'gif'
  if (bytes.length >= 12 && bytes.subarray(0, 4).toString('ascii') === 'RIFF' && bytes.subarray(8, 12).toString('ascii') === 'WEBP') return 'webp'
  const text = bytes.subarray(0, 80).toString('utf8').trimStart()
  if (text.startsWith('<svg') || text.startsWith('<?xml')) return 'svg'
  return 'unknown'
}

function extensionOf(name) {
  return name.slice(name.lastIndexOf('.') + 1).toLowerCase()
}

function expectedExtension(kind) {
  if (kind === 'jpeg') return 'jpg'
  return kind
}

function changeLabel(resultSize, originalSize) {
  if (resultSize < originalSize) return `节省 ${Math.round((1 - resultSize / originalSize) * 100)}%`
  if (resultSize === originalSize) return '保持原图'
  return `增大 ${Math.round((resultSize / originalSize - 1) * 100)}%`
}

function savingPercent(original, finalSize) {
  if (!original || !finalSize) return 0
  return Math.round((1 - finalSize / original) * 100)
}

function pngHasAlpha(bytes) {
  const colorType = bytes[25]
  if (colorType === 4 || colorType === 6) return true
  return bytes.includes(Buffer.from('tRNS'))
}

async function installHooks(page) {
  const problems = []
  const ignore = (text) => /favicon\.ico/i.test(text || '')
  page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`))
  page.on('console', (message) => {
    if (message.type() !== 'error') return
    const text = message.text()
    if (ignore(text)) return
    problems.push(`console: ${text}`)
  })
  page.on('requestfailed', (request) => {
    const url = request.url()
    if (ignore(url)) return
    problems.push(`requestfailed: ${url} ${request.failure()?.errorText || ''}`)
  })
  page.on('response', (response) => {
    if (response.status() < 400) return
    const url = response.url()
    if (ignore(url)) return
    problems.push(`http ${response.status()} ${url}`)
  })
  await page.addInitScript(() => {
    window.__doneCount = 0
    window.__blobDownloads = []
    const origClick = HTMLAnchorElement.prototype.click
    HTMLAnchorElement.prototype.click = function () {
      if (this.download && String(this.href).startsWith('blob:')) {
        const href = this.href
        window.__blobDownloads.push(fetch(href).then((response) => ({
          type: response.headers.get('content-type') || '',
        })).catch(() => ({ type: '' })))
      }
      return origClick.call(this)
    }
    window.__scanDone = () => {
      document.querySelectorAll('.el-message__content').forEach((node) => {
        if (!node.textContent?.includes('已完成') || node.dataset.seen) return
        node.dataset.seen = '1'
        window.__doneCount += 1
      })
    }
    const observe = () => {
      new MutationObserver(() => window.__scanDone()).observe(document.body, { childList: true, subtree: true, characterData: true })
    }
    if (document.body) observe()
    else document.addEventListener('DOMContentLoaded', observe)
  })
  return problems
}

async function compress(page) {
  const before = await page.evaluate(() => window.__doneCount)
  await page.getByRole('button', { name: '开始压缩' }).click()
  await page.waitForFunction((start) => {
    window.__scanDone?.()
    const error = document.querySelector('.file-meta .error')
    if (error?.textContent) throw new Error(error.textContent)
    return window.__doneCount > start
  }, before, { timeout: 90_000 })
  await expect(page.getByRole('button', { name: '开始压缩' })).toBeEnabled()
  await expect(page.locator('.progress-block')).toHaveCount(0)
}

async function clickDownload(page, locator) {
  const before = await page.evaluate(() => window.__blobDownloads.length)
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    locator.click(),
  ])
  const bytes = Buffer.from(await download.createReadStream().then(async (stream) => {
    const chunks = []
    for await (const chunk of stream) chunks.push(chunk)
    return Buffer.concat(chunks)
  }))
  const created = await page.evaluate(async (start) => Promise.all(window.__blobDownloads.slice(start)), before)
  return { name: download.suggestedFilename(), bytes, type: created.at(-1)?.type || '' }
}

test.beforeAll(() => {
  writeFileSync(bigPngPath, noisyPng())
})

test.beforeEach(async ({ page }) => {
  page.__problems = await installHooks(page)
  await page.goto('/')
  await expect(page).toHaveTitle('Halo图压 · 图片压缩')
})

test.afterEach(async ({ page }) => {
  expect(page.__problems, page.__problems.join('\n')).toEqual([])
})

test('smart mode compresses the fixture set and downloads a single file plus a ZIP', async ({ page }) => {
  const originals = batch.map((item) => ({
    ...item,
    bytes: readFileSync(join(fixtures, item.path)),
  }))
  await page.locator('input.native-picker').setInputFiles(originals.map((item) => join(fixtures, item.path)))
  await expect(page.locator('article.file-row')).toHaveCount(originals.length)
  await expect(page.getByRole('radio', { name: '智能压缩' })).toBeChecked()

  await compress(page)
  await expect(page.locator('.summary')).toContainText(`已完成 ${originals.length} 张`)
  await expect(page.locator('.file-meta .notice')).toHaveCount(0)

  const rows = page.locator('article.file-row')
  for (let index = 0; index < originals.length; index += 1) {
    await expect(rows.nth(index).locator('.file-meta strong')).toHaveText(originals[index].label)
  }

  const gifRow = rows.filter({ hasText: 'anim.gif' })
  const single = await clickDownload(page, gifRow.getByTitle('下载'))
  expect(single.name).toBe('anim.jpg')
  expect(single.type).toBe('image/jpeg')
  expect(sniff(single.bytes)).toBe('jpeg')

  const zipDownload = await clickDownload(page, page.getByRole('button', { name: '下载 ZIP 压缩包' }))
  expect(zipDownload.name).toBe('compressed-images.zip')
  expect(zipDownload.type).toBe('application/zip')
  expect(zipDownload.bytes.subarray(0, 2).toString('ascii')).toBe('PK')

  const zip = await JSZip.loadAsync(zipDownload.bytes)
  const names = Object.keys(zip.files)
  expect(names).toEqual(originals.map((item) => item.out))
  expect(new Set(names).size).toBe(names.length)

  let originalTotal = 0
  let finalTotal = 0
  for (let index = 0; index < originals.length; index += 1) {
    const item = originals[index]
    const entry = await zip.files[item.out].async('nodebuffer')
    const kind = sniff(entry)
    expect(createHash('sha256').update(entry).digest('hex'), item.out).toBe(golden[item.out].sha256)
    expect(entry.length, item.out).toBe(golden[item.out].bytes)
    expect(kind, item.out).toBe(item.kind)
    expect(extensionOf(item.out)).toBe(expectedExtension(item.kind))
    expect(entry.length).toBeGreaterThan(0)
    if (item.kind === 'jpeg') expect(entry.subarray(0, 3)).not.toEqual(Buffer.from('GIF'))
    if (item.alpha) expect(pngHasAlpha(entry)).toBe(true)
    if (item.shrink) expect(entry.length).toBeLessThan(item.bytes.length * (1 - item.shrink))
    if (item.maxRatio) expect(entry.length).toBeLessThanOrEqual(item.bytes.length * item.maxRatio)
    const label = changeLabel(entry.length, item.bytes.length)
    await expect(rows.nth(index).locator('.result-meta span')).toHaveText(label)
    originalTotal += item.bytes.length
    finalTotal += entry.length
  }

  expect(single.bytes.equals(await zip.files['anim.jpg'].async('nodebuffer'))).toBe(true)
  const saving = savingPercent(originalTotal, finalTotal)
  const summary = saving > 0 ? `共节省 ${saving}%` : '处理完成'
  await expect(page.locator('.summary strong')).toHaveText(summary)
})

test('custom quality does not leak back into smart mode', async ({ page }) => {
  await page.locator('input.native-picker').setInputFiles(join(fixtures, 'hq.jpg'))
  await expect(page.locator('article.file-row')).toHaveCount(1)
  await compress(page)
  await expect(page.getByRole('button', { name: '下载图片' })).toBeEnabled()
  const rowDownload = page.locator('article.file-row').getByTitle('下载')
  const smart = await clickDownload(page, rowDownload)
  expect(sniff(smart.bytes)).toBe('jpeg')
  expect(smart.type).toBe('image/jpeg')

  await page.locator('.scheme-radios').getByText('自定义', { exact: true }).click()
  await expect(page.getByRole('radio', { name: '自定义' })).toBeChecked()
  const slider = page.locator('.quality-slider [role="slider"]').first()
  await slider.focus()
  await slider.press('Home')
  await expect(page.locator('.custom-settings-inline b').first()).toHaveText('10')

  await compress(page)
  const custom = await clickDownload(page, rowDownload)
  expect(sniff(custom.bytes)).toBe('jpeg')
  expect(custom.bytes.equals(smart.bytes)).toBe(false)
  expect(custom.bytes.length).toBeLessThan(smart.bytes.length)

  await page.locator('.scheme-radios').getByText('智能压缩', { exact: true }).click()
  await expect(page.getByRole('radio', { name: '智能压缩' })).toBeChecked()
  await expect(page.locator('.custom-settings-inline')).toHaveCount(0)
  await compress(page)
  const again = await clickDownload(page, rowDownload)
  expect(again.bytes.equals(smart.bytes)).toBe(true)
  expect(again.type).toBe('image/jpeg')
  expect(again.name).toBe('hq.jpg')
})

test('level 5 compresses a JPEG smaller than level 1', async ({ page }) => {
  await page.locator('input.native-picker').setInputFiles(join(fixtures, 'hq.jpg'))
  await page.locator('.scheme-radios').getByText('档位', { exact: true }).click()
  await page.locator('.level-chip').filter({ hasText: '保真' }).click()
  await compress(page)
  const rowDownload = page.locator('article.file-row').getByTitle('下载')
  const fine = await clickDownload(page, rowDownload)
  await page.locator('.level-chip').filter({ hasText: '极限' }).click()
  await compress(page)
  const tiny = await clickDownload(page, rowDownload)
  expect(sniff(fine.bytes)).toBe('jpeg')
  expect(sniff(tiny.bytes)).toBe('jpeg')
  expect(tiny.bytes.length).toBeLessThan(fine.bytes.length)
})

test('a large PNG keeps the main thread responsive', async ({ page }) => {
  await page.locator('input.native-picker').setInputFiles(bigPngPath)
  await expect(page.locator('article.file-row')).toHaveCount(1)
  await page.evaluate(() => {
    window.__maxGap = 0
    window.__longTasks = []
    window.__lastFrame = performance.now()
    const tick = (now) => {
      const gap = now - window.__lastFrame
      window.__lastFrame = now
      if (gap > window.__maxGap) window.__maxGap = gap
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
    const observer = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) window.__longTasks.push(entry.duration)
    })
    observer.observe({ type: 'longtask', buffered: false })
  })
  await compress(page)
  const stats = await page.evaluate(() => ({
    maxGap: window.__maxGap,
    maxLong: window.__longTasks.reduce((max, value) => Math.max(max, value), 0),
    longTasks: window.__longTasks.map((value) => Math.round(value)),
  }))
  console.log(`responsive maxGap=${Math.round(stats.maxGap)} maxLong=${Math.round(stats.maxLong)} longTasks=${stats.longTasks.join(',')}`)
  expect(stats.maxGap).toBeLessThan(1000)
  expect(stats.maxLong).toBeLessThan(1000)
})

test('one file can be cancelled without failing the rest of the batch', async ({ page }) => {
  await page.locator('input.native-picker').setInputFiles([bigPngPath, join(fixtures, 'icon.svg')])
  await expect(page.locator('article.file-row')).toHaveCount(2)
  await page.getByRole('button', { name: '开始压缩' }).click()
  await page.locator('article.file-row').first().getByTitle('取消').click()
  await expect(page.locator('article.file-row').first().locator('.cancelled')).toHaveText('已取消')
  await expect(page.locator('article.file-row').nth(1).locator('.result-meta strong')).not.toHaveText('—')
  await expect(page.getByRole('button', { name: '开始压缩' })).toBeEnabled()
  await expect(page.locator('.file-meta .error')).toHaveCount(0)
  await expect(page.locator('.summary')).toContainText('已完成 1 张')
})

test('an animated GIF keeps only the first frame unless the original is kept', async ({ page }) => {
  const source = readFileSync(join(fixtures, 'motion.gif'))
  await page.locator('input.native-picker').setInputFiles(join(fixtures, 'motion.gif'))
  const row = page.locator('article.file-row')
  await expect(row).toHaveCount(1)
  await expect(row.locator('.notice')).toHaveText('动图只保留了第一帧')
  await compress(page)
  await expect(row.locator('.notice')).toHaveText('动图只保留了第一帧')
  const jpeg = await clickDownload(page, row.getByTitle('下载'))
  expect(jpeg.name).toBe('motion.jpg')
  expect(jpeg.type).toBe('image/jpeg')
  expect(sniff(jpeg.bytes)).toBe('jpeg')

  await row.getByRole('button', { name: '保留原 GIF' }).click()
  await expect(row.locator('.notice')).toHaveText('已保留原 GIF 动图')
  const gif = await clickDownload(page, row.getByTitle('下载'))
  expect(gif.name).toBe('motion.gif')
  expect(gif.type).toBe('image/gif')
  expect(sniff(gif.bytes)).toBe('gif')
  expect(gif.bytes.equals(source)).toBe(true)

  await row.getByRole('button', { name: '取消保留' }).click()
  await expect(row.locator('.notice')).toHaveText('动图只保留了第一帧')
  await expect(row.getByTitle('下载')).toHaveCount(0)
})

test('an undecodable HEIC explains why and what to do', async ({ page }) => {
  const heicPath = join(tmpdir(), 'halo-compress-bad.heic')
  writeFileSync(heicPath, Buffer.from('not-a-heic-image'))
  await page.locator('input.native-picker').setInputFiles(heicPath)
  const row = page.locator('article.file-row')
  await expect(row).toHaveCount(1)
  await page.getByRole('button', { name: '开始压缩' }).click()
  const error = row.locator('.error')
  await expect(error).toContainText('请改用 Safari', { timeout: 30_000 })
  await expect(error).toContainText('JPG')
  await expect(error).not.toHaveText('压缩失败')
  await expect(page.getByRole('button', { name: '开始压缩' })).toBeEnabled()
  await expect(page.locator('.summary')).toHaveCount(0)
  await expect(row.locator('.result-meta strong')).toHaveCount(0)
  page.__problems = page.__problems.filter((item) => !/^console: Worker error:/.test(item))
})

test('cancel-all stops the current file and skips the rest', async ({ page }) => {
  await page.locator('input.native-picker').setInputFiles([bigPngPath, join(fixtures, 'icon.svg')])
  await expect(page.locator('article.file-row')).toHaveCount(2)
  await page.getByRole('button', { name: '开始压缩' }).click()
  await page.getByRole('button', { name: '全部取消' }).click()
  await expect(page.locator('.file-meta .cancelled')).toHaveCount(2)
  await expect(page.locator('.file-meta .error')).toHaveCount(0)
  await expect(page.getByRole('button', { name: '开始压缩' })).toBeEnabled()
  await expect(page.locator('.summary')).toHaveCount(0)
})
