import { computed, nextTick, ref, watch } from 'vue'
import { createApp } from 'vue'
import ElementPlus, { ElMessage } from 'element-plus'
import 'element-plus/dist/index.css'
import { Delete, Download, Files, Picture, PictureRounded, RefreshRight, Setting, UploadFilled } from '@element-plus/icons-vue'
import JSZip from 'jszip'
import { optimize as optimizeSvg } from 'svgo/dist/svgo.browser.js'
import { rustFeatures } from './qingya-features.js'
import { coreAdvise, coreAnalyze, coreAvifPlan, coreCompare, coreJpegPlan, corePlan, coreWebpPlan, qingyaWasmUrl } from './qingya-core.js'
import { attachAdvice } from './advice-smart.mjs'
import { searchAvifCandidates, avifEncodeOptions } from './avif-smart.mjs'
import { searchJpegCandidates } from './jpeg-smart.mjs'
import { searchPngCandidates } from './png-smart.mjs'
import { drawScaled } from './resize-smart.mjs'
import { searchWebpCandidates, webpEncodeOptions } from './webp-smart.mjs'
import './style.css'

const supportedExtensions = ['jpg', 'jpeg', 'png', 'webp', 'gif', 'svg', 'avif', 'heic', 'heif']
const acceptedAttribute = supportedExtensions.map((extension) => `.${extension}`).join(',')
const sizeOptions = [
  { value: 'original', label: '原尺寸', description: '不改变图片宽高，仅进行压缩' },
  { value: 'custom', label: '最长边', description: '限制最长边，另一边等比缩放' },
  { value: 'width', label: '固定宽度', description: '固定宽度，高度等比缩放' },
  { value: 'height', label: '固定高度', description: '固定高度，宽度等比缩放' },
  { value: 'short', label: '固定短边', description: '固定短边，长边等比缩放' },
  { value: 'long', label: '固定长边', description: '固定长边，短边等比缩放' },
  { value: 'crop-ratio', label: '按比例裁剪', description: '裁剪为指定比例，居中保留画面' },
  { value: 'crop-size', label: '按尺寸裁剪', description: '裁剪为指定宽高，居中保留画面' },
]

const codecBase = '/codecs'
const pngJpegPromise = window.__picSmallerCodecs
  ? Promise.resolve(window.__picSmallerCodecs)
  : import(/* @vite-ignore */ `${codecBase}/png/index.mjs`).then(async (png) => {
      const jpeg = await import(/* @vite-ignore */ `${codecBase}/jpeg/index.mjs`)
      return { ...png, ...jpeg }
    })

const wasmModules = window.__picSmallerWasm || {}
const wasmModuleCache = new Map()
const loadWasmModule = async (name) => {
  if (!wasmModules[name]) return null
  if (!wasmModuleCache.has(name)) wasmModuleCache.set(name, wasmModules[name]({ wasmBinary: wasmModules[`${name}Binary`] }))
  return wasmModuleCache.get(name)
}

const pngcrushPromise = (() => {
  const bundle = window.__pngcrushWasm
  if (!bundle) return Promise.resolve(null)
  const binaryFromBase64 = (value) => Uint8Array.from(atob(value), (character) => character.charCodeAt(0)).buffer
  const workerSource = bundle.workerSource.replace(
    'pngcrush.callMain([...extraArgs, \'input.png\', \'output.png\']);',
    'try { pngcrush.callMain([...extraArgs, \'input.png\', \'output.png\']); } catch (exitError) { /* pngcrush reports success by exiting */ }',
  )
  const workerUrl = URL.createObjectURL(new Blob([workerSource], { type: 'application/javascript' }))
  const moduleUrl = URL.createObjectURL(new Blob([bundle.moduleSource], { type: 'application/javascript' }))
  const binaryUrl = URL.createObjectURL(new Blob([binaryFromBase64(bundle.wasmBase64)], { type: 'application/wasm' }))

  return Promise.resolve(async (file, bruteForce = false) => {
    const bytes = file instanceof Blob ? new Uint8Array(await file.arrayBuffer()) : file
    return new Promise((resolve, reject) => {
      const worker = new Worker(workerUrl)
      const finish = (callback) => {
        if (settled) return
        settled = true
        clearTimeout(timeout)
        worker.terminate()
        callback()
      }
      let settled = false
      const timeout = setTimeout(() => finish(() => reject(new Error('PNGCrush 处理超时'))), bruteForce ? 120000 : 20000)
      worker.addEventListener('error', () => finish(() => reject(new Error('PNGCrush 处理失败'))))
      worker.addEventListener('message', (event) => {
        const data = event.data || {}
        if (data.type === 'resolved') finish(() => resolve(data.file))
        if (data.type === 'err' || data.type === 'rejected') finish(() => reject(new Error(data.message || 'PNGCrush 处理失败')))
      })
      worker.postMessage({
        type: 'run',
        file: bytes,
        wasmJSUrl: moduleUrl,
        wasmBinaryUrl: binaryUrl,
        args: bruteForce
          ? ['-brute', '-rem', 'alla', '-nofilecheck', '-reduce']
          : ['-rem', 'alla', '-nofilecheck', '-reduce', '-m', '6'],
      }, bytes?.buffer ? [bytes.buffer] : [])
    })
  })
})()

const formatBytes = (bytes = 0) => {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10240 ? 1 : 0)} KB`
  return `${(bytes / 1024 / 1024).toFixed(bytes < 10 * 1024 * 1024 ? 2 : 1)} MB`
}
const extensionOf = (file) => (file.name.match(/\.([^.]+)$/)?.[1] || '').toLowerCase()
const isSupported = (file) => supportedExtensions.includes(extensionOf(file)) || /^image\/(jpeg|png|webp|gif|svg|avif|heic|heif)$/i.test(file.type)
const isHeic = (file) => ['heic', 'heif'].includes(extensionOf(file)) || /^image\/hei[cf]$/i.test(file.type)
const extensionFor = (output) => output === 'webp' ? 'webp' : output === 'png' ? 'png' : output === 'avif' ? 'avif' : output === 'svg' ? 'svg' : 'jpg'
const nameFor = (file, output) => `${file.name.replace(/\.[^.]+$/, '')}.${extensionFor(output)}`
const isSvg = (file) => extensionOf(file) === 'svg' || file.type === 'image/svg+xml'
const outputForOriginalFile = (file) => {
  const extension = extensionOf(file)
  if (extension === 'jpeg' || extension === 'jpg' || file.type === 'image/jpeg') return 'jpg'
  if (extension === 'png' || file.type === 'image/png') return 'png'
  if (extension === 'webp' || file.type === 'image/webp') return 'webp'
  if (extension === 'avif' || file.type === 'image/avif') return 'avif'
  if (extension === 'svg' || file.type === 'image/svg+xml') return 'svg'
  return 'jpg'
}
const download = (blob, name) => {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = name
  anchor.click()
  setTimeout(() => URL.revokeObjectURL(url), 1200)
}

const readEntries = (reader) => new Promise((resolve, reject) => reader.readEntries(resolve, reject))
const readEntryFiles = async (entry) => {
  if (entry.isFile) return new Promise((resolve, reject) => entry.file(resolve, reject))
  if (!entry.isDirectory) return []
  const reader = entry.createReader()
  const entries = []
  let batch = []
  do {
    batch = await readEntries(reader)
    entries.push(...batch)
  } while (batch.length)
  const nested = await Promise.all(entries.map(readEntryFiles))
  return nested.flat(Infinity)
}

const readHandleFiles = async (handle) => {
  if (handle.kind === 'file') return handle.getFile()
  const nested = []
  for await (const child of handle.values()) nested.push(await readHandleFiles(child))
  return nested.flat(Infinity)
}

createApp({
  components: { Delete, Download, Files, Picture, PictureRounded, RefreshRight, Setting, UploadFilled },
  setup() {
    const files = ref([])
    const filePicker = ref(null)
    const processing = ref(false)
    const dragging = ref(false)
    const mode = ref('standard')
    const customCompression = computed({
      get: () => mode.value === 'custom',
      set: (enabled) => {
        mode.value = enabled ? 'custom' : 'standard'
      },
    })
    const formatMode = ref('original')
    const output = ref('jpg')
    const activeSettingsTab = ref('jpg')
    const jpgBackground = ref('#ffffff')
    const formatChoice = computed({
      get: () => formatMode.value === 'original' ? 'original' : output.value,
      set: (value) => {
        if (value === 'original') {
          formatMode.value = 'original'
          return
        }
        formatMode.value = 'specified'
        output.value = value
        handleOutputChange(value)
      },
    })

    watch([formatMode, output], ([nextFormatMode, nextOutput]) => {
      if (nextOutput === 'svg') mode.value = 'standard'
      if (nextFormatMode === 'specified' && nextOutput !== 'svg') activeSettingsTab.value = nextOutput
    })

    function handleJpgBackgroundChange(eventOrValue) {
      const value = typeof eventOrValue === 'string' ? eventOrValue : eventOrValue?.target?.value
      jpgBackground.value = value || '#ffffff'
    }
    function handleOutputChange(value) {
      if (value !== 'svg') activeSettingsTab.value = value
    }
    const targetOutputFor = (file) => formatMode.value === 'original' ? outputForOriginalFile(file) : output.value
    const sizeMode = ref('original')
    const maxEdge = ref(1920)
    const quality = ref(85)
    const pngColors = ref(128)
    const pngDither = ref(0.5)
    const pngEncoder = ref('pngcrush')
    const extreme = ref(false)
    const jpegProgressive = ref(true)
    const jpegOptimize = ref(true)
    const jpegTrellis = ref(true)
    const jpegTrellisLoops = ref(3)
    const webpMethod = ref(4)
    const webpSharpYuv = ref(false)
    const webpLossless = ref(false)
    const avifQuality = ref(50)
    const avifSpeed = ref(6)
    const cropRatioW = ref(16)
    const cropRatioH = ref(9)
    const cropWidth = ref(1920)
    const cropHeight = ref(1080)
    const progress = ref(0)
    const stageLabel = ref('')
    const progressIndex = ref(0)
    const elapsed = ref(0)
    const currentName = ref('')
    const formatElapsed = (value) => value < 10 ? value.toFixed(1) : String(Math.round(value))
    const progressText = computed(() => {
      const total = Math.max(files.value.length, 1)
      return `${stageLabel.value || '正在压缩'} ${currentName.value} · 第 ${progressIndex.value + 1}/${total} 张 · 已用 ${formatElapsed(elapsed.value)} 秒`
    })

    const completed = computed(() => files.value.filter((item) => item.status === 'done'))
    const originalTotal = computed(() => files.value.reduce((sum, item) => sum + item.file.size, 0))
    const finalTotal = computed(() => completed.value.reduce((sum, item) => sum + item.result.size, 0))
    const saving = computed(() => originalTotal.value && finalTotal.value ? Math.round((1 - finalTotal.value / originalTotal.value) * 100) : 0)
    const canRun = computed(() => files.value.length > 0 && !processing.value)

    const addFiles = (incoming) => {
      const allFiles = Array.from(incoming || []).filter(Boolean)
      const candidates = allFiles.filter(isSupported)
      const skipped = allFiles.length - candidates.length
      if (skipped) ElMessage.warning('仅支持 JPG、PNG、WebP、GIF、SVG、AVIF、HEIC / HEIF 图片')
      const existing = new Set(files.value.map((item) => `${item.file.name}-${item.file.size}-${item.file.lastModified}`))
      candidates.forEach((file) => {
        const key = `${file.name}-${file.size}-${file.lastModified}`
        if (existing.has(key)) return
        existing.add(key)
        files.value.push({
          id: `${key}-${Math.random()}`,
          file,
          url: URL.createObjectURL(file),
          previewable: !isHeic(file),
          status: 'ready',
          result: null,
          error: '',
        })
      })
    }

    const openPicker = () => filePicker.value?.click()
    const handlePickerChange = (event) => {
      addFiles(event.target.files)
      event.target.value = ''
    }
    const onDragOver = (event) => {
      event.preventDefault()
      dragging.value = true
    }
    const onDragLeave = (event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) dragging.value = false
    }
    const onDrop = async (event) => {
      event.preventDefault()
      dragging.value = false
      const items = Array.from(event.dataTransfer?.items || [])
      const dropped = []
      for (const item of items) {
        try {
          if (item.getAsFileSystemHandle) {
            const handle = await item.getAsFileSystemHandle()
            if (handle) dropped.push(await readHandleFiles(handle))
          } else if (item.webkitGetAsEntry) {
            const entry = item.webkitGetAsEntry()
            if (entry) dropped.push(await readEntryFiles(entry))
          } else {
            const file = item.getAsFile?.()
            if (file) dropped.push(file)
          }
        } catch {
          const file = item.getAsFile?.()
          if (file) dropped.push(file)
        }
      }
      const fallback = dropped.flat(Infinity)
      addFiles(fallback.length ? fallback : event.dataTransfer?.files)
    }
    const removeFile = (item) => {
      URL.revokeObjectURL(item.url)
      if (item.result?.url) URL.revokeObjectURL(item.result.url)
      files.value = files.value.filter((file) => file.id !== item.id)
    }
    const clearFiles = () => {
      files.value.forEach((item) => { URL.revokeObjectURL(item.url); if (item.result?.url) URL.revokeObjectURL(item.result.url) })
      files.value = []
      progress.value = 0
    }

    const getResize = (sourceWidth, sourceHeight) => {
      if (sizeMode.value === 'original') return { sx: 0, sy: 0, sw: sourceWidth, sh: sourceHeight, width: sourceWidth, height: sourceHeight }
      const edge = Math.max(64, Math.min(16384, Number(maxEdge.value) || 1920))
      if (sizeMode.value === 'width') return { sx: 0, sy: 0, sw: sourceWidth, sh: sourceHeight, width: edge, height: Math.max(1, Math.round(sourceHeight * edge / sourceWidth)) }
      if (sizeMode.value === 'height') return { sx: 0, sy: 0, sw: sourceWidth, sh: sourceHeight, width: Math.max(1, Math.round(sourceWidth * edge / sourceHeight)), height: edge }
      if (sizeMode.value === 'short' || sizeMode.value === 'long') {
        const basis = sizeMode.value === 'short' ? Math.min(sourceWidth, sourceHeight) : Math.max(sourceWidth, sourceHeight)
        const ratio = edge / basis
        return { sx: 0, sy: 0, sw: sourceWidth, sh: sourceHeight, width: Math.max(1, Math.round(sourceWidth * ratio)), height: Math.max(1, Math.round(sourceHeight * ratio)) }
      }
      if (sizeMode.value === 'crop-ratio') {
        const targetRatio = Number(cropRatioW.value) / Number(cropRatioH.value)
        let sw = sourceWidth, sh = sourceHeight, sx = 0, sy = 0
        if (sourceWidth / sourceHeight > targetRatio) { sw = sourceHeight * targetRatio; sx = (sourceWidth - sw) / 2 }
        else { sh = sourceWidth / targetRatio; sy = (sourceHeight - sh) / 2 }
        return { sx, sy, sw, sh, width: Math.max(1, Math.round(sw)), height: Math.max(1, Math.round(sh)) }
      }
      if (sizeMode.value === 'crop-size') {
        const targetWidth = Math.max(1, Number(cropWidth.value) || 1920)
        const targetHeight = Math.max(1, Number(cropHeight.value) || 1080)
        const ratio = Math.max(targetWidth / sourceWidth, targetHeight / sourceHeight)
        const sw = targetWidth / ratio
        const sh = targetHeight / ratio
        return { sx: (sourceWidth - sw) / 2, sy: (sourceHeight - sh) / 2, sw, sh, width: targetWidth, height: targetHeight }
      }
      const ratio = Math.min(1, edge / Math.max(sourceWidth, sourceHeight))
      return { sx: 0, sy: 0, sw: sourceWidth, sh: sourceHeight, width: Math.max(1, Math.round(sourceWidth * ratio)), height: Math.max(1, Math.round(sourceHeight * ratio)) }
    }

    const readBitmap = async (file) => {
      if (isHeic(file)) {
        if (!window.HeicTo) throw new Error('当前离线版未加载 HEIC 解码器')
        return window.HeicTo({ blob: file, type: 'bitmap' })
      }
      if ('createImageBitmap' in window) {
        try {
          return await createImageBitmap(file)
        } catch {
          // SVG and a few browser-specific formats need the Image fallback.
        }
      }
      const image = new Image()
      const url = URL.createObjectURL(file)
      image.src = url
      await image.decode()
      URL.revokeObjectURL(url)
      return image
    }
    const canvasBlob = (canvas, type, imageQuality) => new Promise((resolve, reject) => {
      canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('浏览器未能编码此图片')), type, imageQuality)
    })
    const pixelsOf = (ctx, width, height) => {
      const imageData = ctx.getImageData(0, 0, width, height)
      return { imageData, data: new Uint8Array(imageData.data.buffer, imageData.data.byteOffset, imageData.data.byteLength) }
    }
    const encoderLabel = (name) => name === 'mozjpeg' ? 'MozJPEG' : name === 'webp' ? 'WebP' : 'AVIF'
    let encoderWorker = null
    let encoderRequestId = 0
    const encoderPending = new Map()
    const ensureEncoderWorker = () => {
      if (encoderWorker) return
        const scriptUrl = new URL('embedded-codecs.js', window.location.href).href
        const analyzerUrl = qingyaWasmUrl()
        const source = `
          self.window = self
          importScripts(${JSON.stringify(scriptUrl)})
          const cache = new Map()
          const plainAnalysis = (view) => ({
            width: view.width, height: view.height,
            colorCountEstimate: view.colorCountEstimate, colorEntropy: view.colorEntropy,
            edgeDensity: view.edgeDensity, textureComplexity: view.textureComplexity,
            gradientScore: view.gradientScore, hasTransparency: view.hasTransparency,
            transparentRatio: view.transparentRatio, semiTransparentRatio: view.semiTransparentRatio,
            imageType: view.imageType, confidence: view.confidence, sampledPixels: view.sampledPixels,
          })
          self.onmessage = async (event) => {
            const { id, kind, name, image, width, height, options } = event.data
            if (kind === 'analyze') {
              try {
                if (!self.__qingyaCore) {
                  const mod = await import(${JSON.stringify(analyzerUrl)})
                  await mod.default()
                  self.__qingyaCore = mod
                }
                const view = self.__qingyaCore.analyzeImage(image, width, height)
                const analysis = plainAnalysis(view)
                if (view.free) view.free()
                self.postMessage({ id, analysis })
              } catch (error) {
                self.postMessage({ id, error: error && error.message ? error.message : '分析失败' })
              }
              return
            }
            try {
              const factories = self.__picSmallerWasm || {}
              if (!factories[name]) throw new Error('编码器不可用')
              if (!cache.has(name)) cache.set(name, factories[name]({ wasmBinary: factories[name + 'Binary'] }))
              const module = await cache.get(name)
              if (!module.encode) throw new Error('编码器不可用')
              const encoded = module.encode(image, width, height, options)
              const bytes = encoded instanceof Uint8Array ? new Uint8Array(encoded) : new Uint8Array(encoded)
              self.postMessage({ id, bytes }, [bytes.buffer])
            } catch (error) {
              self.postMessage({ id, error: error && error.message ? error.message : '编码失败' })
            }
          }
        `
        encoderWorker = new Worker(URL.createObjectURL(new Blob([source], { type: 'application/javascript' })))
        encoderWorker.onmessage = (event) => {
          const pending = encoderPending.get(event.data?.id)
          if (!pending) return
          encoderPending.delete(event.data.id)
          if (event.data.error) pending.reject(new Error(event.data.error))
          else if (event.data.analysis) pending.resolve(event.data.analysis)
          else pending.resolve(event.data.bytes)
        }
        encoderWorker.onerror = () => {
          encoderPending.forEach(({ reject: fail }) => fail(new Error('编码器启动失败')))
          encoderPending.clear()
          encoderWorker.terminate()
          encoderWorker = null
        }
    }
    const encodeOffThread = (name, imageData, options) => new Promise((resolve, reject) => {
      ensureEncoderWorker()
      const id = ++encoderRequestId
      const image = new Uint8Array(imageData.data)
      encoderPending.set(id, { resolve, reject })
      encoderWorker.postMessage({ id, name, image, width: imageData.width, height: imageData.height, options }, [image.buffer])
    })
    const analyzeOffThread = (imageData) => new Promise((resolve, reject) => {
      if (!rustFeatures.imageAnalyzer) {
        resolve(null)
        return
      }
      try {
        ensureEncoderWorker()
      } catch (error) {
        reject(error)
        return
      }
      const image = new Uint8Array(imageData.data)
      const id = ++encoderRequestId
      encoderPending.set(id, { resolve, reject })
      encoderWorker.postMessage({ id, kind: 'analyze', image, width: imageData.width, height: imageData.height }, [image.buffer])
    })
    const wasmBlob = async (name, imageData, options, type) => {
      try {
        return new Blob([await encodeOffThread(name, imageData, options)], { type })
      } catch (error) {
        const module = await loadWasmModule(name)
        if (!module?.encode) throw new Error(error?.message || `${encoderLabel(name)} WASM 编码器不可用`)
        return new Blob([module.encode(imageData.data, imageData.width, imageData.height, options)], { type })
      }
    }

    const paintFrame = () => new Promise((resolve) => requestAnimationFrame(() => resolve()))
    const paletteError = async (source, blob) => {
      const bitmap = await createImageBitmap(blob)
      const canvas = document.createElement('canvas')
      canvas.width = bitmap.width
      canvas.height = bitmap.height
      const context = canvas.getContext('2d', { willReadFrequently: true })
      context.drawImage(bitmap, 0, 0)
      const output = context.getImageData(0, 0, canvas.width, canvas.height).data
      const pixels = source.data
      const stride = Math.max(4, Math.floor(pixels.length / 4 / 8000) * 4)
      let sum = 0
      let count = 0
      for (let index = 0; index < pixels.length; index += stride) {
        for (let channel = 0; channel < 3; channel += 1) {
          sum += Math.abs(pixels[index + channel] - output[index + channel])
          count += 1
        }
      }
      bitmap.close?.()
      return sum / count
    }
    const decodeEncoded = async (blob) => {
      const bitmap = await createImageBitmap(blob)
      const scratch = document.createElement('canvas')
      scratch.width = bitmap.width
      scratch.height = bitmap.height
      const context = scratch.getContext('2d', { willReadFrequently: true })
      context.drawImage(bitmap, 0, 0)
      bitmap.close?.()
      return context.getImageData(0, 0, scratch.width, scratch.height).data
    }
    const compress = async (file, report) => {
      const targetOutput = targetOutputFor(file)
      if (targetOutput === 'svg') {
        if (!isSvg(file)) throw new Error('SVG 输出仅支持 SVG 输入')
        report?.('正在优化 SVG', 0.35)
        await paintFrame()
        const source = await file.text()
        const optimized = optimizeSvg(source, { multipass: true, path: file.name })
        const svgBlob = new Blob([optimized.data], { type: 'image/svg+xml' })
        return svgBlob.size < file.size ? svgBlob : file
      }
      report?.('正在读取图片', 0.12)
      await paintFrame()
      const image = await readBitmap(file)
      report?.('正在调整尺寸', 0.34)
      await paintFrame()
      const sourceWidth = image.width || image.naturalWidth
      const sourceHeight = image.height || image.naturalHeight
      const { sx, sy, sw, sh, width, height } = getResize(sourceWidth, sourceHeight)
      const unchanged = sx === 0 && sy === 0 && width === sourceWidth && height === sourceHeight
      const sameFormat = targetOutput === outputForOriginalFile(file)
      const keepIfLarger = (encoded) => unchanged && sameFormat && encoded.size >= file.size ? file : encoded
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const ctx = canvas.getContext('2d', { alpha: true, colorSpace: 'srgb' })
      ctx.imageSmoothingEnabled = true
      ctx.imageSmoothingQuality = 'high'
      if (targetOutput === 'jpg') {
        ctx.fillStyle = jpgBackground.value
        ctx.fillRect(0, 0, width, height)
      }
      if (rustFeatures.imageResizer && sizeMode.value !== 'original' && (width < sw || height < sh)) {
        drawScaled(ctx, image, sx, sy, sw, sh, width, height)
      } else {
        ctx.drawImage(image, sx, sy, sw, sh, 0, 0, width, height)
      }
      image.close?.()

      const outputType = targetOutput === 'webp' ? 'image/webp' : targetOutput === 'png' ? 'image/png' : targetOutput === 'avif' ? 'image/avif' : 'image/jpeg'
      const qualityValue = mode.value === 'custom' ? quality.value / 100 : 0.85
      const { imageData, data } = pixelsOf(ctx, width, height)
      if (rustFeatures.imageAnalyzer) {
        try { await analyzeOffThread(imageData) } catch { /* WASM 分析失败时继续使用现有编码器 */ }
      }
      report?.('正在编码', 0.58)
      await paintFrame()
      let result
      if (targetOutput === 'png' && rustFeatures.pngOptimizer && mode.value === 'standard') {
        try {
          const codecs = await pngJpegPromise
          const smart = await searchPngCandidates({
            pixels: data,
            width,
            height,
            extreme: mode.value === 'custom' && extreme.value,
            budgetMs: mode.value === 'custom' && extreme.value ? 20000 : 8000,
            analyze: coreAnalyze,
            planFor: corePlan,
            compare: coreCompare,
            quantize: (pixels, imageWidth, imageHeight, colors, dither) => {
              report?.(`正在编码 PNG ${colors} 色`, 0.7)
              return codecs.quantizePng({ data: pixels, width: imageWidth, height: imageHeight }, colors, dither)
            },
            optimise: async (pixels, imageWidth, imageHeight, level) => {
              const blob = await codecs.optimisePng(pixels, imageWidth, imageHeight, level)
              return { size: blob.size, bytes: blob }
            },
          })
          if (smart.output?.bytes) result = smart.output.bytes
        } catch {
          result = undefined
        }
      }
      if (!result && targetOutput === 'png' && mode.value === 'standard') {
        const codecs = await pngJpegPromise
        const levels = [64, 16, 4]
        let chosen = null
        for (let step = 0; step < levels.length; step += 1) {
          const colors = levels[step]
          report?.(`正在编码 ${colors} 色`, 0.55 + step * 0.12)
          await paintFrame()
          const encoded = await codecs.encodePng(imageData, colors, 1, false)
          const error = await paletteError(imageData, encoded)
          if (error <= 2 && (!chosen || encoded.size < chosen.size)) chosen = encoded
        }
        result = chosen || await codecs.encodePng(imageData, 256, 1, false)
      } else if (!result && targetOutput === 'png') {
        const pngBlob = unchanged && sameFormat && pngEncoder.value === 'pngcrush' ? file : await canvasBlob(canvas, 'image/png')
        if (pngEncoder.value === 'pngcrush') {
          const crush = await pngcrushPromise
          if (!crush) throw new Error('PNGCrush WASM 编码器不可用')
          try {
            result = await crush(pngBlob, extreme.value)
          } catch (error) {
            if (!String(error?.message || '').includes('超时')) throw error
            result = pngBlob
          }
        } else {
          const codecs = await pngJpegPromise
          result = await codecs.encodePng(imageData, pngColors.value, pngDither.value, extreme.value)
        }
      } else if (targetOutput === 'jpg') {
        const jpegOptions = (quality) => ({
          quality, baseline: false, arithmetic: false,
          progressive: jpegProgressive.value, optimize_coding: jpegOptimize.value,
          smoothing: 0, color_space: 3, quant_table: 3,
          trellis_multipass: jpegTrellis.value, trellis_opt_zero: jpegTrellis.value,
          trellis_opt_table: jpegTrellis.value, trellis_loops: Number(jpegTrellisLoops.value) || 3,
          auto_subsample: true, chroma_subsample: 2, separate_chroma_quality: false,
          chroma_quality: quality,
        })
        if (rustFeatures.jpegOptimizer && mode.value === 'standard') {
          try {
            const smart = await searchJpegCandidates({
              pixels: data,
              width,
              height,
              analyze: coreAnalyze,
              planFor: coreJpegPlan,
              compare: coreCompare,
              encode: async (quality) => {
                report?.(`正在编码 JPEG 质量 ${quality}`, 0.7)
                await paintFrame()
                const blob = await wasmBlob('mozjpeg', { data, width, height }, jpegOptions(quality), outputType)
                return { size: blob.size, bytes: blob }
              },
              decode: decodeEncoded,
            })
            if (smart.output?.bytes) result = smart.output.bytes
          } catch {
            result = undefined
          }
        }
        if (!result) result = await wasmBlob('mozjpeg', { data, width, height }, jpegOptions(Math.round(qualityValue * 100)), outputType)
      } else if (targetOutput === 'webp') {
        if (rustFeatures.webpOptimizer && mode.value === 'standard') {
          try {
            const smart = await searchWebpCandidates({
              pixels: data,
              width,
              height,
              analyze: coreAnalyze,
              planFor: coreWebpPlan,
              compare: coreCompare,
              encode: async (quality) => {
                report?.(`正在编码 WebP 质量 ${quality}`, 0.7)
                await paintFrame()
                const blob = await wasmBlob('webp', { data, width, height }, webpEncodeOptions(quality), outputType)
                return { size: blob.size, bytes: blob }
              },
              decode: decodeEncoded,
            })
            if (smart.output?.bytes) result = smart.output.bytes
          } catch {
            result = undefined
          }
        }
        if (!result) result = await wasmBlob('webp', { data, width, height }, {
          quality: Math.round(qualityValue * 100), target_size: 0, target_PSNR: 0, method: Number(webpMethod.value),
          sns_strength: 50, filter_strength: 60, filter_sharpness: 0, filter_type: 1, partitions: 0, segments: 4,
          pass: 1, show_compressed: 0, preprocessing: 0, autofilter: 0, partition_limit: 0,
          alpha_compression: 1, alpha_filtering: 1, alpha_quality: Math.round(qualityValue * 100),
          lossless: webpLossless.value ? 1 : 0, exact: 0, image_hint: 0, emulate_jpeg_size: 0,
          thread_level: 0, low_memory: 0, near_lossless: Math.round(qualityValue * 100), use_delta_palette: 0,
          use_sharp_yuv: webpSharpYuv.value ? 1 : 0,
        }, outputType)
      } else if (targetOutput === 'avif') {
        if (rustFeatures.avifOptimizer && mode.value === 'standard') {
          try {
            const smart = await searchAvifCandidates({
              pixels: data,
              width,
              height,
              analyze: coreAnalyze,
              planFor: coreAvifPlan,
              compare: coreCompare,
              encode: async (quality) => {
                const blob = await wasmBlob('avif', { data, width, height }, avifEncodeOptions(quality), outputType)
                return { size: blob.size, bytes: blob }
              },
              decode: decodeEncoded,
            })
            if (smart.output?.bytes) result = smart.output.bytes
          } catch {
            result = undefined
          }
        }
        if (!result) result = await wasmBlob('avif', { data, width, height }, {
          quality: Number(avifQuality.value), qualityAlpha: -1, denoiseLevel: 0, tileRowsLog2: 0, tileColsLog2: 0,
          speed: Number(avifSpeed.value), subsample: 1, chromaDeltaQ: false, sharpness: 0,
          enableSharpYUV: false, enableSharpDownsampling: false, tune: 0,
        }, outputType)
      } else {
        result = await canvasBlob(canvas, outputType, outputType === 'image/png' ? undefined : qualityValue)
      }
      try {
        await attachAdvice(rustFeatures.compressionAdvisor, result, async () => coreAdvise(await coreAnalyze(data, width, height)))
      } catch {
        /* 建议失败不改变输出字节 */
      }
      const output = keepIfLarger(result)
      if (result?.qingyaAdvice) output.qingyaAdvice = result.qingyaAdvice
      return output
    }

    const runCompression = async () => {
      if (!files.value.length) return
      if (['custom', 'width', 'height', 'short', 'long'].includes(sizeMode.value) && (!Number.isInteger(Number(maxEdge.value)) || Number(maxEdge.value) < 64 || Number(maxEdge.value) > 16384)) return ElMessage.warning('请输入 64–16384 之间的整数像素值')
      if (sizeMode.value === 'crop-ratio' && (!(Number(cropRatioW.value) > 0) || !(Number(cropRatioH.value) > 0))) return ElMessage.warning('请填写有效的裁剪比例')
      if (sizeMode.value === 'crop-size' && (![cropWidth.value, cropHeight.value].every((value) => Number.isInteger(Number(value)) && Number(value) >= 64 && Number(value) <= 16384))) return ElMessage.warning('请填写 64–16384 之间的裁剪宽高')
      processing.value = true
      progress.value = 2
      stageLabel.value = '正在准备'
      progressIndex.value = 0
      elapsed.value = 0
      const startedAt = Date.now()
      const elapsedTimer = setInterval(() => {
        elapsed.value = Math.round((Date.now() - startedAt) / 100) / 10
      }, 200)
      try {
        const total = files.value.length
        for (let index = 0; index < total; index += 1) {
          const item = files.value[index]
          if (!item) continue
          progressIndex.value = index
          item.status = 'processing'
          item.stage = '正在准备'
          item.error = ''
          currentName.value = item.file.name
          const report = (label, fraction) => {
            stageLabel.value = label
            item.stage = label
            progress.value = Math.min(99, Math.max(progress.value, Math.round(((index + fraction) / total) * 100)))
          }
          await paintFrame()
          try {
            const blob = await compress(item.file, report)
            if (item.result?.url) URL.revokeObjectURL(item.result.url)
            item.result = { blob, size: blob.size, url: URL.createObjectURL(blob), name: nameFor(item.file, targetOutputFor(item.file)) }
            item.status = 'done'
            item.stage = ''
          } catch (error) {
            item.status = 'error'
            item.stage = ''
            item.error = error?.message || '压缩失败'
          }
          progress.value = Math.round(((index + 1) / total) * 100)
          await paintFrame()
        }
        if (completed.value.length) ElMessage.success(`已完成 ${completed.value.length} 张图片压缩`)
      } finally {
        clearInterval(elapsedTimer)
        currentName.value = ''
        stageLabel.value = ''
        processing.value = false
      }
    }

    const downloadOne = (item) => item.result && download(item.result.blob, item.result.name)
    const downloadAll = async () => {
      if (!completed.value.length) return
      if (completed.value.length === 1) return downloadOne(completed.value[0])
      const zip = new JSZip()
      completed.value.forEach((item) => zip.file(item.result.name, item.result.blob))
      download(await zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } }), 'compressed-images.zip')
    }

    return {
      acceptedAttribute, filePicker, files, dragging, mode, customCompression, formatMode, formatChoice, output, handleOutputChange, activeSettingsTab, jpgBackground, handleJpgBackgroundChange, sizeMode, sizeOptions, maxEdge, quality, pngColors, pngDither, pngEncoder, extreme,
      jpegProgressive, jpegOptimize, jpegTrellis, jpegTrellisLoops, webpMethod, webpSharpYuv, webpLossless,
      avifQuality, avifSpeed, cropRatioW, cropRatioH, cropWidth, cropHeight, processing, progress, progressText, currentName, completed, originalTotal, finalTotal,
      saving, canRun, formatBytes, openPicker, handlePickerChange, onDragOver, onDragLeave, onDrop, removeFile, clearFiles, runCompression, downloadOne, downloadAll,
    }
  },
  template: `
    <div class="app-shell">
      <main class="page-content">
        <section class="workspace">
          <aside class="settings-panel">
            <el-form label-position="top" class="settings-form">
             <el-form-item label="输出格式"><el-select v-model="formatChoice" class="format-mode-select" popper-class="format-mode-popper"><el-option label="原格式" value="original"/><el-option label="JPG" value="jpg"/><el-option label="PNG" value="png"/><el-option label="WebP" value="webp"/><el-option label="AVIF" value="avif"/></el-select></el-form-item>
              <el-form-item label="输出尺寸" class="output-size-item"><el-select v-model="sizeMode" class="size-select" popper-class="size-select-popper" placeholder="请选择尺寸"><el-option v-for="option in sizeOptions" :key="option.value" :label="option.label" :value="option.value"><div class="size-option"><span>{{ option.label }}</span><small>{{ option.description }}</small></div></el-option></el-select><div v-if="['custom', 'width', 'height', 'short', 'long'].includes(sizeMode)" class="edge-input"><el-input-number v-model="maxEdge" :min="64" :max="16384" controls-position="right"/><span>px</span></div><div v-if="sizeMode === 'crop-ratio'" class="crop-inputs"><el-input-number v-model="cropRatioW" :min="1" :max="9999" controls-position="right"/><span>:</span><el-input-number v-model="cropRatioH" :min="1" :max="9999" controls-position="right"/></div><div v-if="sizeMode === 'crop-size'" class="crop-inputs"><el-input-number v-model="cropWidth" :min="64" :max="16384" controls-position="right"/><span>×</span><el-input-number v-model="cropHeight" :min="64" :max="16384" controls-position="right"/><span>px</span></div></el-form-item>
              <el-form-item class="compression-scheme-item"><el-checkbox v-model="customCompression" class="custom-compression-toggle">自定义</el-checkbox></el-form-item>
              <div v-if="mode === 'custom' && !(formatMode === 'specified' && output === 'svg')" class="custom-settings-inline" :class="{ 'is-specified-format': formatMode === 'specified' }">
              <div class="custom-settings-inline__body"><el-tabs v-model="activeSettingsTab" class="settings-tabs"><el-tab-pane label="JPG" name="jpg"><div class="jpg-inline-fill"><div class="jpg-inline-fill__text"><strong>透明填充色</strong><small>透明区域填充为所选颜色</small></div><input class="native-color-picker" type="color" v-model="jpgBackground" @change="handleJpgBackgroundChange"/></div><div class="dialog-control"><div class="control-label secondary-label">图片质量 <b>{{ quality }}</b></div><el-slider v-model="quality" class="quality-slider" :class="{ 'has-fill': quality > 10 }" :min="10" :max="100"/></div><div class="dialog-subtitle">高级参数</div><div class="dialog-checks"><el-checkbox v-model="jpegProgressive">渐进式扫描</el-checkbox><el-checkbox v-model="jpegOptimize">优化霍夫曼表</el-checkbox><el-checkbox v-model="jpegTrellis">Trellis 量化</el-checkbox></div><div class="dialog-control trellis-control"><div class="control-label secondary-label">Trellis 迭代次数 <b>{{ jpegTrellisLoops }}</b></div><el-slider v-model="jpegTrellisLoops" :class="{ 'has-fill': jpegTrellisLoops > 1 }" :min="1" :max="5" :step="1"/></div></el-tab-pane><el-tab-pane label="PNG" name="png"><div class="dialog-subtitle">压缩方案</div><el-radio-group v-model="pngEncoder" class="png-scheme-group"><el-radio label="pngcrush">无损压缩</el-radio><el-radio label="oxipng">调色板压缩</el-radio></el-radio-group><div class="dialog-control" :class="{ 'is-disabled': pngEncoder === 'pngcrush' }"><div class="control-label secondary-label">颜色数量 <b>{{ pngColors }} 色</b></div><el-slider v-model="pngColors" :class="{ 'has-fill': pngColors > 2 }" :min="2" :max="256" :disabled="pngEncoder === 'pngcrush'"/><div class="control-label secondary-label">抖色强度 <b>{{ Number(pngDither).toString() }}</b></div><el-slider v-model="pngDither" :class="{ 'has-fill': pngDither > 0 }" :min="0" :max="1" :step="0.05" :disabled="pngEncoder === 'pngcrush'"/></div><el-checkbox v-model="extreme" class="dialog-extreme">极限优化 <small>提高 PNG 优化等级，通常文件更小</small></el-checkbox></el-tab-pane><el-tab-pane label="WebP" name="webp"><div class="dialog-control"><div class="control-label secondary-label">图片质量 <b>{{ quality }}</b></div><el-slider v-model="quality" class="quality-slider" :class="{ 'has-fill': quality > 10 }" :min="10" :max="100"/><div class="control-label secondary-label">编码方法 <b>{{ webpMethod }}</b></div><el-slider v-model="webpMethod" :class="{ 'has-fill': webpMethod > 0 }" :min="0" :max="6" :step="1"/></div><div class="dialog-checks"><el-checkbox v-model="webpSharpYuv">使用 Sharp YUV</el-checkbox><el-checkbox v-model="webpLossless">无损压缩</el-checkbox></div></el-tab-pane><el-tab-pane label="AVIF" name="avif"><div class="dialog-control"><div class="control-label secondary-label">图片质量 <b>{{ avifQuality }}</b></div><el-slider v-model="avifQuality" :class="{ 'has-fill': avifQuality > 0 }" :min="0" :max="100"/><div class="control-label secondary-label">编码速度 <b>{{ avifSpeed }}</b></div><el-slider v-model="avifSpeed" :class="{ 'has-fill': avifSpeed > 0 }" :min="0" :max="10"/></div></el-tab-pane><el-tab-pane label="SVG" name="svg"><div class="svg-settings-note"><strong>SVGO 优化</strong><span>SVG 将自动使用 SVGO 优化，无需额外参数。</span></div></el-tab-pane></el-tabs></div></div>
              <div v-if="false">
              <div v-if="mode === 'custom' && output !== 'svg' && !(output === 'png' && pngEncoder === 'pngcrush')" class="control-box"><template v-if="output === 'png'"><div class="control-label secondary-label">颜色数量 <b>{{ pngColors }} 色</b></div><el-slider v-model="pngColors" :min="2" :max="256"/><div class="control-label secondary-label">抖色强度 <b>{{ Number(pngDither).toString() }}</b></div><el-slider v-model="pngDither" :min="0" :max="1" :step="0.05"/></template><template v-else-if="output === 'avif'"><div class="control-label secondary-label">图片质量 <b>{{ avifQuality }}</b></div><el-slider v-model="avifQuality" :min="0" :max="100"/><div class="control-label secondary-label">编码速度 <b>{{ avifSpeed }}</b></div><el-slider v-model="avifSpeed" :min="0" :max="10"/></template><template v-else><div class="control-label secondary-label">图片质量 <b>{{ quality }}</b></div><el-slider v-model="quality" :min="10" :max="100"/></template></div>
              <div v-if="mode === 'custom' && output === 'jpg'" class="codec-box"><div class="codec-subtitle secondary-label">高级参数</div><div class="check-grid"><el-checkbox v-model="jpegProgressive"><span>渐进式扫描</span><el-tooltip content="让 JPEG 按多次扫描逐步显示，适合网络加载。" placement="top"><svg class="field-help" viewBox="0 0 1024 1024" aria-hidden="true"><path d="M512.50142 958.397886c-119.320573 0-231.499491-46.465265-315.871087-130.837884C112.258737 743.188406 65.792449 631.010511 65.792449 511.688915c0-119.319549 46.466288-231.499491 130.837884-315.871087C281.002952 111.445208 393.180847 64.979944 512.50142 64.979944s231.499491 46.465265 315.871087 130.837884c84.372619 84.372619 130.837884 196.551538 130.837884 315.871087 0 119.321596-46.465265 231.499491-130.837884 315.871087C744.000911 911.932622 631.821993 958.397886 512.50142 958.397886zM512.50142 105.962334c-223.718271 0-405.726581 182.00831-405.726581 405.726581s182.00831 405.726581 405.726581 405.726581c223.718271 0 405.727605-182.00831 405.727605-405.726581S736.220714 105.962334 512.50142 105.962334z" fill="currentColor"/><path d="M510.150886 775.953647c-18.107403 0-32.745798-14.678304-32.745798-32.785707L477.405087 452.191846c0-18.108426 14.638395-32.785707 32.745798-32.785707 18.107403 0 32.745798 14.678304 32.745798 32.785707l0 290.976094C542.896684 761.275343 528.258289 775.953647 510.150886 775.953647z" fill="currentColor"/><path d="M511.357364 296.458969m-45.080731 0a44.054 44.054 0 1 0 90.161463 0 44.054 44.054 0 1 0-90.161463 0Z" fill="currentColor"/></svg></el-tooltip></el-checkbox><el-checkbox v-model="jpegOptimize"><span>优化霍夫曼表</span><el-tooltip content="重新优化 JPEG 的霍夫曼编码表，通常可进一步减小文件体积。" placement="top"><svg class="field-help" viewBox="0 0 1024 1024" aria-hidden="true"><path d="M512.50142 958.397886c-119.320573 0-231.499491-46.465265-315.871087-130.837884C112.258737 743.188406 65.792449 631.010511 65.792449 511.688915c0-119.319549 46.466288-231.499491 130.837884-315.871087C281.002952 111.445208 393.180847 64.979944 512.50142 64.979944s231.499491 46.465265 315.871087 130.837884c84.372619 84.372619 130.837884 196.551538 130.837884 315.871087 0 119.321596-46.465265 231.499491-130.837884 315.871087C744.000911 911.932622 631.821993 958.397886 512.50142 958.397886zM512.50142 105.962334c-223.718271 0-405.726581 182.00831-405.726581 405.726581s182.00831 405.726581 405.726581 405.726581c223.718271 0 405.727605-182.00831 405.727605-405.726581S736.220714 105.962334 512.50142 105.962334z" fill="currentColor"/><path d="M510.150886 775.953647c-18.107403 0-32.745798-14.678304-32.745798-32.785707L477.405087 452.191846c0-18.108426 14.638395-32.785707 32.745798-32.785707 18.107403 0 32.745798 14.678304 32.745798 32.785707l0 290.976094C542.896684 761.275343 528.258289 775.953647 510.150886 775.953647z" fill="currentColor"/><path d="M511.357364 296.458969m-45.080731 0a44.054 44.054 0 1 0 90.161463 0 44.054 44.054 0 1 0-90.161463 0Z" fill="currentColor"/></svg></el-tooltip></el-checkbox><el-checkbox v-model="jpegTrellis"><span>Trellis 量化</span><el-tooltip content="搜索更优的量化结果，压缩更充分，但编码时间更长。" placement="top"><svg class="field-help" viewBox="0 0 1024 1024" aria-hidden="true"><path d="M512.50142 958.397886c-119.320573 0-231.499491-46.465265-315.871087-130.837884C112.258737 743.188406 65.792449 631.010511 65.792449 511.688915c0-119.319549 46.466288-231.499491 130.837884-315.871087C281.002952 111.445208 393.180847 64.979944 512.50142 64.979944s231.499491 46.465265 315.871087 130.837884c84.372619 84.372619 130.837884 196.551538 130.837884 315.871087 0 119.321596-46.465265 231.499491-130.837884 315.871087C744.000911 911.932622 631.821993 958.397886 512.50142 958.397886zM512.50142 105.962334c-223.718271 0-405.726581 182.00831-405.726581 405.726581s182.00831 405.726581 405.726581 405.726581c223.718271 0 405.727605-182.00831 405.727605-405.726581S736.220714 105.962334 512.50142 105.962334z" fill="currentColor"/><path d="M510.150886 775.953647c-18.107403 0-32.745798-14.678304-32.745798-32.785707L477.405087 452.191846c0-18.108426 14.638395-32.785707 32.745798-32.785707 18.107403 0 32.745798 14.678304 32.745798 32.785707l0 290.976094C542.896684 761.275343 528.258289 775.953647 510.150886 775.953647z" fill="currentColor"/><path d="M511.357364 296.458969m-45.080731 0a44.054 44.054 0 1 0 90.161463 0 44.054 44.054 0 1 0-90.161463 0Z" fill="currentColor"/></svg></el-tooltip></el-checkbox></div><div class="codec-inline"><span class="field-label">Trellis 迭代次数 <el-tooltip content="Trellis 搜索的迭代次数，数值越高通常压缩更充分，编码时间也更长。" placement="top"><svg class="field-help" viewBox="0 0 1024 1024" aria-hidden="true"><path d="M512.50142 958.397886c-119.320573 0-231.499491-46.465265-315.871087-130.837884C112.258737 743.188406 65.792449 631.010511 65.792449 511.688915c0-119.319549 46.466288-231.499491 130.837884-315.871087C281.002952 111.445208 393.180847 64.979944 512.50142 64.979944s231.499491 46.465265 315.871087 130.837884c84.372619 84.372619 130.837884 196.551538 130.837884 315.871087 0 119.321596-46.465265 231.499491-130.837884 315.871087C744.000911 911.932622 631.821993 958.397886 512.50142 958.397886zM512.50142 105.962334c-223.718271 0-405.726581 182.00831-405.726581 405.726581s182.00831 405.726581 405.726581 405.726581c223.718271 0 405.727605-182.00831 405.727605-405.726581S736.220714 105.962334 512.50142 105.962334z" fill="currentColor"/><path d="M510.150886 775.953647c-18.107403 0-32.745798-14.678304-32.745798-32.785707L477.405087 452.191846c0-18.108426 14.638395-32.785707-32.745798-32.785707 18.107403 0 32.745798 14.678304 32.745798 32.785707l0 290.976094C542.896684 761.275343 528.258289 775.953647 510.150886 775.953647z" fill="currentColor"/><path d="M511.357364 296.458969m-45.080731 0a44.054 44.054 0 1 0 90.161463 0 44.054 44.054 0 1 0-90.161463 0Z" fill="currentColor"/></svg></el-tooltip></span><el-input-number v-model="jpegTrellisLoops" :min="1" :max="5" controls-position="right"/></div></div>
              <el-checkbox v-if="output === 'png'" v-model="extreme" class="extreme-option"><span>极限优化</span><small>提高 PNG 优化等级，通常文件更小</small></el-checkbox>
              </div>
              
            </el-form>
          </aside>

          <section class="upload-panel">
            <div v-if="files.length" class="upload-heading"><el-button v-if="files.length" text type="danger" @click="clearFiles"><el-icon><Delete /></el-icon>清空列表</el-button></div>
            <input ref="filePicker" class="native-picker" type="file" :accept="acceptedAttribute" multiple @change="handlePickerChange">
            <div class="drop-zone" :class="{ 'is-dragging': dragging }" @click="openPicker" @dragover="onDragOver" @dragleave="onDragLeave" @drop="onDrop"><el-icon class="drop-icon"><UploadFilled /></el-icon><div class="drop-title">拖拽图片或文件夹到这里</div><div class="drop-desc">或 <em>点击选择图片</em></div><div class="drop-support">支持 JPG、PNG、WebP、GIF、SVG、AVIF、HEIC / HEIF；GIF、HEIC / HEIF 使用“原格式”时输出为 JPG。</div></div>
            <div v-if="files.length" class="file-list"><div class="list-head"><span>文件</span><span>压缩结果</span><span></span></div><article v-for="item in files" :key="item.id" class="file-row"><img v-if="item.previewable" :src="item.url" :alt="item.file.name"><div v-else class="file-thumb"><el-icon><Picture /></el-icon></div><div class="file-meta"><strong>{{ item.file.name }}</strong><span>{{ formatBytes(item.file.size) }}</span><span v-if="item.status === 'processing'" class="processing">{{ item.stage || '正在处理…' }}</span><span v-if="item.status === 'error'" class="error">{{ item.error }}</span></div><div class="result-meta"><template v-if="item.status === 'done'"><strong>{{ formatBytes(item.result.size) }}</strong><span :class="item.result.size <= item.file.size ? 'saved' : 'increased'">{{ item.result.size < item.file.size ? '节省 ' + Math.round((1 - item.result.size / item.file.size) * 100) + '%' : item.result.size === item.file.size ? '保持原图' : '增大 ' + Math.round((item.result.size / item.file.size - 1) * 100) + '%' }}</span></template><span v-else>—</span></div><div class="file-actions"><el-button v-if="item.status === 'done'" circle text type="primary" @click="downloadOne(item)" title="下载"><el-icon><Download /></el-icon></el-button><el-button circle text type="danger" @click="removeFile(item)" title="移除"><el-icon><Delete /></el-icon></el-button></div></article></div>
            <el-empty v-else description="还没有选择图片" :image-size="76"><template #image><el-icon class="empty-icon"><Picture /></el-icon></template></el-empty>
            <div v-if="processing" class="progress-block"><div><span>{{ progressText }}</span><b>{{ progress }}%</b></div><el-progress :percentage="progress" :show-text="false" :stroke-width="7" striped striped-flow :duration="10"/></div>
            <footer class="actions"><div v-if="completed.length" class="summary"><span>已完成 {{ completed.length }} 张</span><strong>{{ saving > 0 ? '共节省 ' + saving + '%' : '处理完成' }}</strong></div><div class="action-buttons"><el-button :disabled="!canRun" :loading="processing" size="large" @click="runCompression"><el-icon><RefreshRight /></el-icon>开始压缩</el-button><el-button type="primary" size="large" :disabled="!completed.length || processing" @click="downloadAll"><el-icon><Files /></el-icon>{{ completed.length > 1 ? '下载 ZIP 压缩包' : '下载图片' }}</el-button></div></footer>
          </section>
        </section>
      </main>
    </div>
  `,
}).use(ElementPlus).mount('#app')
