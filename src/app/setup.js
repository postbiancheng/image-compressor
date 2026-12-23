import { computed, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import JSZip from 'jszip'
import { COMPRESSION_LEVELS } from '../compress/compression-profile.mjs'
import { savingPercent } from './batch-results.mjs'
import { isCancelledError } from '../runtime/job-errors.mjs'
import { createCompressor } from '../sdk/index.mjs'
import { batchSummaryLabel, formatBytes, formatProgress, resultChangeClass, resultChangeLabel } from './display-stats.mjs'
import { zipEntries, triggerDownload } from './download-batch.mjs'
import { normalizeJpgBackground } from '../compress/format-choice.mjs'
import { acceptedAttribute, collectDroppedFiles, fileKey, filesToAdd, isGif, isHeic } from '../runtime/file-intake.mjs'
import { GIF_FIRST_FRAME_NOTICE, GIF_KEPT_NOTICE, gifDropsAnimation, inspectGif } from '../compress/gif-frames.mjs'
import { paintFrame } from '../runtime/image-decode.mjs'
import { nameFor } from '../compress/output-policy.mjs'
import { compressionWarning } from './run-validation.mjs'
import { sizeOptions } from './size-options.mjs'

export function setupApp() {
  const files = ref([])
  const filePicker = ref(null)
  const processing = ref(false)
  const dragging = ref(false)
  const mode = ref('smart')
  const compressionLevel = ref(3)
  const compressionLevels = COMPRESSION_LEVELS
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
    if (nextOutput === 'svg') mode.value = 'smart'
    if (nextFormatMode === 'specified' && nextOutput !== 'svg') activeSettingsTab.value = nextOutput
  })

  function handleJpgBackgroundChange(eventOrValue) {
    jpgBackground.value = normalizeJpgBackground(eventOrValue)
  }
  function handleOutputChange(value) {
    if (value !== 'svg') activeSettingsTab.value = value
  }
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
  const progressText = computed(() => formatProgress({
    stageLabel: stageLabel.value,
    currentName: currentName.value,
    index: progressIndex.value,
    totalFiles: files.value.length,
    elapsed: elapsed.value,
  }))

  const completed = computed(() => files.value.filter((item) => item.status === 'done'))
  const saving = computed(() => savingPercent(files.value))
  const canRun = computed(() => files.value.length > 0 && !processing.value)
  const compressor = createCompressor({ paintFrame })
  const controllers = new Map()
  let stopBatch = false

  const compressOptionsFor = (item) => ({
    mode: mode.value,
    level: compressionLevel.value,
    format: formatMode.value === 'original' ? 'original' : output.value,
    jpgBackground: jpgBackground.value,
    sizeMode: sizeMode.value,
    maxEdge: maxEdge.value,
    cropRatioW: cropRatioW.value,
    cropRatioH: cropRatioH.value,
    cropWidth: cropWidth.value,
    cropHeight: cropHeight.value,
    quality: quality.value,
    keepGifOriginal: Boolean(item?.animated && item.keepGif),
    pngColors: pngColors.value,
    pngDither: pngDither.value,
    pngEncoder: pngEncoder.value,
    extreme: extreme.value,
    jpeg: {
      progressive: jpegProgressive.value,
      optimize: jpegOptimize.value,
      trellis: jpegTrellis.value,
      trellisLoops: jpegTrellisLoops.value,
    },
    webp: {
      method: webpMethod.value,
      lossless: webpLossless.value,
      sharpYuv: webpSharpYuv.value,
    },
    avif: {
      quality: avifQuality.value,
      speed: avifSpeed.value,
    },
  })

  const addFiles = (incoming) => {
    const { skipped, additions } = filesToAdd(files.value, incoming)
    if (skipped) ElMessage.warning('仅支持 JPG、PNG、WebP、GIF、SVG、AVIF、HEIC / HEIF 图片')
    additions.forEach((file) => {
      const key = fileKey(file)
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
    void noteAnimatedGifs(additions)
  }

  const noteAnimatedGifs = async (added) => {
    for (const file of added) {
      if (!isGif(file) || typeof file.arrayBuffer !== 'function') continue
      let info
      try {
        info = inspectGif(new Uint8Array(await file.arrayBuffer()))
      } catch {
        continue
      }
      if (!gifDropsAnimation(info)) continue
      const item = files.value.find((entry) => entry.file === file)
      if (!item) continue
      item.animated = true
      if (!item.keepGif) item.notice = GIF_FIRST_FRAME_NOTICE
    }
  }

  const toggleKeepGif = (item) => {
    if (!item?.animated || processing.value) return
    item.keepGif = !item.keepGif
    item.error = ''
    if (item.keepGif) {
      if (item.result?.url) URL.revokeObjectURL(item.result.url)
      item.result = {
        blob: item.file,
        size: item.file.size,
        url: URL.createObjectURL(item.file),
        name: nameFor(item.file, 'gif'),
      }
      item.status = 'done'
      item.stage = ''
      item.notice = GIF_KEPT_NOTICE
      return
    }
    item.notice = GIF_FIRST_FRAME_NOTICE
    if (item.result?.blob === item.file) {
      URL.revokeObjectURL(item.result.url)
      item.result = null
      item.status = 'ready'
    }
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
    const dropped = await collectDroppedFiles(Array.from(event.dataTransfer?.items || []))
    addFiles(dropped.length ? dropped : event.dataTransfer?.files)
  }
  const removeFile = (item) => {
    controllers.get(item.id)?.abort()
    URL.revokeObjectURL(item.url)
    if (item.result?.url) URL.revokeObjectURL(item.result.url)
    files.value = files.value.filter((file) => file.id !== item.id)
  }
  const clearFiles = () => {
    stopBatch = true
    controllers.forEach((controller) => controller.abort())
    files.value.forEach((item) => { URL.revokeObjectURL(item.url); if (item.result?.url) URL.revokeObjectURL(item.result.url) })
    files.value = []
    progress.value = 0
  }
  const cancelFile = (item) => {
    if (!item || item.status === 'done' || item.status === 'cancelled' || item.status === 'error') return
    item.status = 'cancelled'
    item.stage = ''
    item.error = ''
    controllers.get(item.id)?.abort()
  }
  const cancelAllFiles = () => {
    stopBatch = true
    files.value.forEach((item) => cancelFile(item))
  }

  const runCompression = async () => {
    if (!files.value.length) return
    const warning = compressionWarning({
      sizeMode: sizeMode.value,
      maxEdge: maxEdge.value,
      cropRatioW: cropRatioW.value,
      cropRatioH: cropRatioH.value,
      cropWidth: cropWidth.value,
      cropHeight: cropHeight.value,
    })
    if (warning) return ElMessage.warning(warning)
    stopBatch = false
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
      const batch = [...files.value]
      const total = batch.length
      for (let index = 0; index < total; index += 1) {
        const item = batch[index]
        if (!item || !files.value.includes(item)) continue
        if (stopBatch || item.status === 'cancelled') {
          item.status = 'cancelled'
          item.stage = ''
          item.error = ''
          continue
        }
        progressIndex.value = index
        item.status = 'processing'
        item.stage = '正在准备'
        item.error = ''
        item.notice = ''
        currentName.value = item.file.name
        const controller = new AbortController()
        controllers.set(item.id, controller)
        const report = (label, fraction) => {
          stageLabel.value = label
          item.stage = label
          progress.value = Math.min(99, Math.max(progress.value, Math.round(((index + fraction) / total) * 100)))
        }
        await paintFrame()
        try {
          if (controller.signal.aborted || item.status === 'cancelled') throw new DOMException('已取消', 'AbortError')
          const result = await compressor.compress(item.file, compressOptionsFor(item), {
            signal: controller.signal,
            onProgress: report,
          })
          const blob = result.blob
          if (controller.signal.aborted || item.status === 'cancelled') {
            item.status = 'cancelled'
            item.stage = ''
            item.error = ''
          } else {
            if (item.result?.url) URL.revokeObjectURL(item.result.url)
            const keptGif = item.animated && item.keepGif
            item.result = {
              blob,
              size: blob.size,
              url: URL.createObjectURL(blob),
              name: result.name,
            }
            item.notice = item.animated ? (keptGif ? GIF_KEPT_NOTICE : GIF_FIRST_FRAME_NOTICE) : (result.notice || blob.qingyaNotice || '')
            item.status = 'done'
            item.stage = ''
          }
        } catch (error) {
          if (item.status === 'cancelled' || isCancelledError(error)) {
            item.status = 'cancelled'
            item.stage = ''
            item.error = ''
          } else {
            item.status = 'error'
            item.stage = ''
            item.error = error?.message || '压缩失败'
          }
        } finally {
          controllers.delete(item.id)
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

  const downloadOne = (item) => item.result && triggerDownload(item.result.blob, item.result.name)
  const downloadAll = async () => {
    if (!completed.value.length) return
    if (completed.value.length === 1) return downloadOne(completed.value[0])
    const zip = new JSZip()
    zipEntries(completed.value).forEach((entry) => zip.file(entry.name, entry.blob))
    triggerDownload(await zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } }), 'compressed-images.zip')
  }

  return {
    acceptedAttribute, filePicker, files, dragging, mode, compressionLevel, compressionLevels, formatMode, formatChoice, output, activeSettingsTab, jpgBackground, handleJpgBackgroundChange, sizeMode, sizeOptions, maxEdge, quality, pngColors, pngDither, pngEncoder, extreme,
    jpegProgressive, jpegOptimize, jpegTrellis, jpegTrellisLoops, webpMethod, webpSharpYuv, webpLossless,
    avifQuality, avifSpeed, cropRatioW, cropRatioH, cropWidth, cropHeight, processing, progress, progressText, completed,
    saving, canRun, formatBytes, resultChangeLabel, resultChangeClass, batchSummaryLabel, openPicker, handlePickerChange, onDragOver, onDragLeave, onDrop, removeFile, clearFiles, cancelFile, cancelAllFiles, toggleKeepGif, runCompression, downloadOne, downloadAll,
  }
}
