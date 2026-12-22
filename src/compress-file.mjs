import { attachAdvice } from './advice-smart.mjs'
import { isCancelledError, isHardStopError } from './job-errors.mjs'
import { searchAvifCandidates } from './avif-smart.mjs'
import { resolveCompressionProfile, usesCustomPanel, usesSmartSearch } from './compression-profile.mjs'
import { avifOptionsForMode, jpegOptionsForMode, webpOptionsForMode } from './encode-options.mjs'
import {
  acceptPaletteEncode,
  isPngcrushTimeout,
  outputMime,
  PNG_PROBE_COLORS,
  pngSmartNeedsLossless,
} from './encode-decisions.mjs'
import { isSvg } from './file-intake.mjs'
import { GIF_KEPT_NOTICE } from './gif-frames.mjs'
import { searchJpegCandidates } from './jpeg-smart.mjs'
import { keepOriginalIfNotSmaller, outputForOriginalFile } from './output-policy.mjs'
import { searchLevelPng } from './png-level.mjs'
import { photoAccepts, qualityAccepts, searchPhotoPalette, searchPngCandidates } from './png-smart.mjs'
import { drawScaled, planFrame } from './resize-smart.mjs'
import { MAX_SVG_BYTES, svgTooLarge } from './svg-limit.mjs'
import { searchWebpCandidates } from './webp-smart.mjs'

/**
 * Compress one file. Browser I/O and the qingya-core bindings are injected so
 * the branch order can be tested without WASM or a canvas.
 */
function throwIfCancelled(signal) {
  if (signal?.aborted) {
    const error = new DOMException('已取消', 'AbortError')
    throw error
  }
}

export async function compressFile(file, report, readSettings, io) {
  throwIfCancelled(io.signal)
  const targetOutput = readSettings().targetOutputFor(file)
  if (targetOutput === 'svg') {
    if (!isSvg(file)) throw new Error('SVG 输出仅支持 SVG 输入')
    if (svgTooLarge(file.size)) throw new Error(`SVG 超过 ${MAX_SVG_BYTES / 1024 / 1024}MB，已跳过优化`)
    report?.('正在优化 SVG', 0.35)
    await io.paintFrame()
    const source = await file.text()
    const optimized = io.optimizeSvg(source, { multipass: true, path: file.name })
    const svgBlob = new Blob([optimized.data], { type: 'image/svg+xml' })
    return svgBlob.size < file.size ? svgBlob : file
  }
  if (readSettings().keepGifOriginal?.(file)) {
    throwIfCancelled(io.signal)
    report?.('保留原 GIF', 0.8)
    await io.paintFrame()
    const blob = typeof file.slice === 'function' ? file.slice(0, file.size, 'image/gif') : file
    blob.qingyaNotice = GIF_KEPT_NOTICE
    return blob
  }
  report?.('正在读取图片', 0.12)
  await io.paintFrame()
  const image = await io.readBitmap(file)
  throwIfCancelled(io.signal)
  report?.('正在调整尺寸', 0.34)
  await io.paintFrame()
  const sourceWidth = image.width || image.naturalWidth
  const sourceHeight = image.height || image.naturalHeight
  const { sx, sy, sw, sh, width, height } = planFrame(sourceWidth, sourceHeight, readSettings().resizeOptions)
  const unchanged = sx === 0 && sy === 0 && width === sourceWidth && height === sourceHeight
  const sameFormat = targetOutput === outputForOriginalFile(file)
  const keepIfLarger = (encoded) => keepOriginalIfNotSmaller(file, encoded, { unchanged, targetOutput })
  const canvas = io.createCanvas()
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d', { alpha: true, colorSpace: 'srgb' })
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  if (targetOutput === 'jpg') {
    ctx.fillStyle = readSettings().jpgBackground
    ctx.fillRect(0, 0, width, height)
  }
  if (io.features.imageResizer && readSettings().sizeMode !== 'original' && (width < sw || height < sh)) {
    drawScaled(ctx, image, sx, sy, sw, sh, width, height)
  } else {
    ctx.drawImage(image, sx, sy, sw, sh, 0, 0, width, height)
  }
  image.close?.()

  const outputType = outputMime(targetOutput)
  const settingsAtEncode = readSettings()
  const profile = resolveCompressionProfile(settingsAtEncode)
  const imageData = ctx.getImageData(0, 0, width, height)
  throwIfCancelled(io.signal)
  const data = new Uint8Array(imageData.data.buffer, imageData.data.byteOffset, imageData.data.byteLength)
  report?.('正在编码', 0.58)
  await io.paintFrame()
  let result
  let smartNotice = ''
  let pngSmart = null
  const noteSmartFallback = () => {
    smartNotice = '智能压缩不可用，已改用固定参数'
  }
  const pngQuantize = (codecs) => (pixels, imageWidth, imageHeight, colors, dither) => {
    throwIfCancelled(io.signal)
    report?.(`正在编码 PNG ${colors} 色`, 0.7)
    return codecs.quantizePng({ data: pixels, width: imageWidth, height: imageHeight }, colors, dither, io.signal)
  }
  const pngOptimise = (codecs) => async (pixels, imageWidth, imageHeight, level) => {
    throwIfCancelled(io.signal)
    const blob = await codecs.optimisePng(pixels, imageWidth, imageHeight, level, io.signal)
    return { size: blob.size, bytes: blob }
  }
  if (targetOutput === 'png' && io.features.pngOptimizer && usesSmartSearch(settingsAtEncode.mode)) {
    try {
      const codecs = await io.pngCodecPromise
      pngSmart = await searchPngCandidates({
        pixels: data,
        width,
        height,
        extreme: false,
        budgetMs: 8000,
        analyze: io.coreAnalyze,
        planFor: io.corePlan,
        compare: io.coreCompare,
        quantize: pngQuantize(codecs),
        optimise: pngOptimise(codecs),
      })
      if (pngSmart.output?.bytes && pngSmart.output.accepted && !pngSmart.plan?.preferLossless) result = pngSmart.output.bytes
      if (!result && profile.allowPhotoPalette && (pngSmart.plan?.preferLossless || pngSmart.qualityStatus === 'unqualified')) {
        const photo = await searchPhotoPalette({
          pixels: data,
          width,
          height,
          dither: pngSmart.plan?.dither ?? 1,
          oxipngLevel: pngSmart.plan?.oxipngLevel || 2,
          quantize: pngQuantize(codecs),
          optimise: pngOptimise(codecs),
          compare: io.coreCompare,
        })
        if (photo.output?.bytes && photo.output.accepted) result = photo.output.bytes
      }
    } catch (error) {
      if (isHardStopError(error)) throw error
      pngSmart = null
      result = undefined
      noteSmartFallback()
    }
  }
  if (!result && targetOutput === 'png' && usesSmartSearch(settingsAtEncode.mode)) {
    const codecs = await io.pngCodecPromise
    if (pngSmartNeedsLossless(pngSmart)) {
      report?.('正在无损压缩 PNG', 0.75)
      await io.paintFrame()
      result = await codecs.optimisePng(data, width, height, pngSmart.plan?.oxipngLevel || 2, io.signal)
    } else if (!pngSmartNeedsLossless(pngSmart)) {
      let chosen = null
      for (let step = 0; step < PNG_PROBE_COLORS.length; step += 1) {
        throwIfCancelled(io.signal)
        const colors = PNG_PROBE_COLORS[step]
        report?.(`正在编码 ${colors} 色`, 0.55 + step * 0.12)
        await io.paintFrame()
        const encoded = await codecs.encodePng(imageData, colors, 1, false, io.signal)
        const error = await io.paletteError(imageData, encoded)
        chosen = acceptPaletteEncode(chosen, encoded, error)
      }
      result = chosen || await codecs.encodePng(imageData, 256, 1, false, io.signal)
    }
  }
  if (result && targetOutput === 'png' && io.features.pngOptimizer && usesSmartSearch(settingsAtEncode.mode)) {
    const codecs = await io.pngCodecPromise
    try {
      const lossless = await codecs.optimisePng(data, width, height, pngSmart?.plan?.oxipngLevel || 2, io.signal)
      if (lossless.size < result.size) result = lossless
    } catch (error) {
      if (isHardStopError(error)) throw error
    }
    if (result.size >= file.size * 0.9) {
      try {
        const palette = await codecs.encodePng(imageData, 256, 1, false, io.signal)
        const decoded = await io.decodeEncoded(palette)
        const metrics = await io.coreCompare(data, decoded, width, height, false)
        if ((qualityAccepts(metrics) || photoAccepts(metrics)) && palette.size < result.size) result = palette
      } catch (error) {
        if (isHardStopError(error)) throw error
      }
    }
  } else if (!result && targetOutput === 'png') {
    const codecs = await io.pngCodecPromise
    if (usesCustomPanel(settingsAtEncode.mode)) {
      const useCrushInput = unchanged && sameFormat && readSettings().pngEncoder === 'pngcrush'
      const pngBlob = useCrushInput ? file : await io.canvasBlob(canvas, 'image/png')
      if (readSettings().pngEncoder === 'pngcrush') {
        const crush = await io.pngcrushPromise
        if (!crush) throw new Error('PNGCrush WASM 编码器不可用')
        try {
          result = await crush(pngBlob, readSettings().extreme, io.signal)
        } catch (error) {
          if (isCancelledError(error)) throw error
          if (!isPngcrushTimeout(error)) throw error
          result = pngBlob
        }
      } else {
        const custom = readSettings()
        result = await codecs.encodePng(imageData, custom.pngColors, custom.pngDither, custom.extreme, io.signal)
      }
    } else if (profile.png.kind === 'lossless') {
      report?.('正在无损压缩 PNG', 0.75)
      await io.paintFrame()
      result = await codecs.optimisePng(data, width, height, profile.png.oxipngLevel || 2, io.signal)
    } else if (profile.png.kind === 'search') {
      const searched = await searchLevelPng({
        pixels: data,
        width,
        height,
        profile: profile.png,
        encode: async (colors, dither, extreme) => {
          throwIfCancelled(io.signal)
          report?.(`正在编码 PNG ${colors} 色`, 0.72)
          await io.paintFrame()
          return codecs.encodePng(imageData, colors, dither, extreme, io.signal)
        },
        optimise: async (pixels, imageWidth, imageHeight, level) => {
          throwIfCancelled(io.signal)
          report?.('正在无损压缩 PNG', 0.68)
          await io.paintFrame()
          return codecs.optimisePng(pixels, imageWidth, imageHeight, level, io.signal)
        },
        decode: io.decodeEncoded,
        compare: io.coreCompare,
      })
      result = searched.output.bytes
    } else {
      report?.(`正在编码 PNG ${profile.png.colors} 色`, 0.72)
      await io.paintFrame()
      result = await codecs.encodePng(imageData, profile.png.colors, profile.png.dither, profile.png.extreme, io.signal)
    }
  } else if (targetOutput === 'jpg') {
    const jpegCustom = readSettings().jpegCustom
    const jpegOptions = (quality) => jpegOptionsForMode(readSettings().mode, quality, jpegCustom)
    if (io.features.jpegOptimizer && usesSmartSearch(settingsAtEncode.mode)) {
      try {
        const smart = await searchJpegCandidates({
          pixels: data,
          width,
          height,
          probeLower: profile.probeLower,
          analyze: io.coreAnalyze,
          planFor: io.coreJpegPlan,
          compare: io.coreCompare,
          encode: async (quality) => {
            throwIfCancelled(io.signal)
            report?.(`正在编码 JPEG 质量 ${quality}`, 0.7)
            await io.paintFrame()
            const blob = await io.wasmBlob('mozjpeg', { data, width, height }, jpegOptions(quality), outputType, io.signal)
            return { size: blob.size, bytes: blob }
          },
          decode: io.decodeEncoded,
        })
        if (smart.output?.bytes) result = smart.output.bytes
      } catch (error) {
        if (isHardStopError(error)) throw error
        result = undefined
        noteSmartFallback()
      }
    }
    if (!result) result = await io.wasmBlob('mozjpeg', { data, width, height }, jpegOptions(profile.jpegQuality), outputType, io.signal)
  } else if (targetOutput === 'webp') {
    if (io.features.webpOptimizer && usesSmartSearch(settingsAtEncode.mode)) {
      try {
        const smart = await searchWebpCandidates({
          pixels: data,
          width,
          height,
          probeLower: profile.probeLower,
          analyze: io.coreAnalyze,
          planFor: io.coreWebpPlan,
          compare: io.coreCompare,
          encode: async (quality) => {
            throwIfCancelled(io.signal)
            report?.(`正在编码 WebP 质量 ${quality}`, 0.7)
            await io.paintFrame()
            const blob = await io.wasmBlob('webp', { data, width, height }, webpOptionsForMode('smart', quality, {}, profile.webpMethod), outputType, io.signal)
            return { size: blob.size, bytes: blob }
          },
          decode: io.decodeEncoded,
        })
        if (smart.output?.bytes) result = smart.output.bytes
      } catch (error) {
        if (isHardStopError(error)) throw error
        result = undefined
        noteSmartFallback()
      }
    }
    if (!result) {
      const custom = readSettings()
      result = await io.wasmBlob('webp', { data, width, height }, webpOptionsForMode(custom.mode, profile.webpQuality, custom.webpCustom, profile.webpMethod), outputType, io.signal)
    }
  } else if (targetOutput === 'avif') {
    if (io.features.avifOptimizer && usesSmartSearch(settingsAtEncode.mode)) {
      try {
        const smart = await searchAvifCandidates({
          pixels: data,
          width,
          height,
          analyze: io.coreAnalyze,
          planFor: io.coreAvifPlan,
          compare: io.coreCompare,
          encode: async (quality) => {
            throwIfCancelled(io.signal)
            const blob = await io.wasmBlob('avif', { data, width, height }, avifOptionsForMode('smart', quality), outputType, io.signal)
            return { size: blob.size, bytes: blob }
          },
          decode: io.decodeEncoded,
        })
        if (smart.output?.bytes) result = smart.output.bytes
      } catch (error) {
        if (isHardStopError(error)) throw error
        result = undefined
        noteSmartFallback()
      }
    }
    if (!result) {
      const custom = readSettings()
      result = await io.wasmBlob('avif', { data, width, height }, avifOptionsForMode(custom.mode, profile.avifQuality, custom.avifCustom), outputType, io.signal)
    }
  } else if (!result) {
    result = await io.canvasBlob(canvas, outputType, outputType === 'image/png' ? undefined : profile.jpegQuality / 100)
  }
  try {
    throwIfCancelled(io.signal)
    await attachAdvice(io.features.compressionAdvisor, result, async () => io.coreAdvise(await io.coreAnalyze(data, width, height)))
  } catch (error) {
    if (isHardStopError(error)) throw error
    /* 建议失败不改变输出字节 */
  }
  throwIfCancelled(io.signal)
  const output = keepIfLarger(result)
  if (result?.qingyaAdvice) output.qingyaAdvice = result.qingyaAdvice
  if (smartNotice && output) output.qingyaNotice = smartNotice
  return output
}
