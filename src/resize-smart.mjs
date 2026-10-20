export const MAX_EDGE = 16384
export const MAX_PIXELS = 40_000_000

/** Shrink a frame so neither side nor the pixel count can exhaust the tab. */
export function fitPixelBudget(width, height, maxEdge = MAX_EDGE, maxPixels = MAX_PIXELS) {
  const w = Number(width)
  const h = Number(height)
  if (!Number.isFinite(w) || !Number.isFinite(h) || w < 1 || h < 1) return { width: 1, height: 1 }
  const roundedW = Math.max(1, Math.round(w))
  const roundedH = Math.max(1, Math.round(h))
  const scale = Math.min(1, maxEdge / roundedW, maxEdge / roundedH, Math.sqrt(maxPixels / (roundedW * roundedH)))
  if (scale >= 1) return { width: roundedW, height: roundedH }
  return {
    width: Math.max(1, Math.floor(roundedW * scale)),
    height: Math.max(1, Math.floor(roundedH * scale)),
  }
}

/**
 * Destination rectangle for a resize mode.
 * Output width and height stay inside MAX_EDGE and MAX_PIXELS.
 */
export function planFrame(sourceWidth, sourceHeight, options = {}) {
  const sourceW = Number(sourceWidth)
  const sourceH = Number(sourceHeight)
  if (!Number.isFinite(sourceW) || !Number.isFinite(sourceH) || sourceW < 1 || sourceH < 1) {
    throw new Error('图片尺寸无效')
  }
  const sizeMode = options.sizeMode || 'original'
  const frame = frameFor(sourceW, sourceH, sizeMode, options)
  const fitted = fitPixelBudget(frame.width, frame.height)
  return { ...frame, width: fitted.width, height: fitted.height }
}

function frameFor(sourceWidth, sourceHeight, sizeMode, options) {
  if (sizeMode === 'original') {
    return { sx: 0, sy: 0, sw: sourceWidth, sh: sourceHeight, width: sourceWidth, height: sourceHeight }
  }
  const edge = Math.max(64, Math.min(MAX_EDGE, Number(options.maxEdge) || 1920))
  if (sizeMode === 'width') {
    return { sx: 0, sy: 0, sw: sourceWidth, sh: sourceHeight, width: edge, height: Math.max(1, Math.round(sourceHeight * edge / sourceWidth)) }
  }
  if (sizeMode === 'height') {
    return { sx: 0, sy: 0, sw: sourceWidth, sh: sourceHeight, width: Math.max(1, Math.round(sourceWidth * edge / sourceHeight)), height: edge }
  }
  if (sizeMode === 'short' || sizeMode === 'long') {
    const basis = sizeMode === 'short' ? Math.min(sourceWidth, sourceHeight) : Math.max(sourceWidth, sourceHeight)
    const ratio = edge / basis
    return { sx: 0, sy: 0, sw: sourceWidth, sh: sourceHeight, width: Math.max(1, Math.round(sourceWidth * ratio)), height: Math.max(1, Math.round(sourceHeight * ratio)) }
  }
  if (sizeMode === 'crop-ratio') {
    const targetRatio = Number(options.cropRatioW) / Number(options.cropRatioH)
    let sw = sourceWidth
    let sh = sourceHeight
    let sx = 0
    let sy = 0
    if (sourceWidth / sourceHeight > targetRatio) {
      sw = sourceHeight * targetRatio
      sx = (sourceWidth - sw) / 2
    } else {
      sh = sourceWidth / targetRatio
      sy = (sourceHeight - sh) / 2
    }
    return { sx, sy, sw, sh, width: Math.max(1, Math.round(sw)), height: Math.max(1, Math.round(sh)) }
  }
  if (sizeMode === 'crop-size') {
    const targetWidth = Math.max(1, Number(options.cropWidth) || 1920)
    const targetHeight = Math.max(1, Number(options.cropHeight) || 1080)
    const ratio = Math.max(targetWidth / sourceWidth, targetHeight / sourceHeight)
    const sw = targetWidth / ratio
    const sh = targetHeight / ratio
    return { sx: (sourceWidth - sw) / 2, sy: (sourceHeight - sh) / 2, sw, sh, width: targetWidth, height: targetHeight }
  }
  const ratio = Math.min(1, edge / Math.max(sourceWidth, sourceHeight))
  return { sx: 0, sy: 0, sw: sourceWidth, sh: sourceHeight, width: Math.max(1, Math.round(sourceWidth * ratio)), height: Math.max(1, Math.round(sourceHeight * ratio)) }
}

/**
 * Intermediate sizes for a downscale that the user already requested.
 * The last step is always the existing target. Upscales are a single step.
 */
export function scaleSteps(sourceWidth, sourceHeight, targetWidth, targetHeight) {
  const steps = []
  let width = sourceWidth
  let height = sourceHeight
  while (width > targetWidth * 2 || height > targetHeight * 2) {
    width = Math.max(targetWidth, Math.round(width / 2))
    height = Math.max(targetHeight, Math.round(height / 2))
    steps.push({ width, height })
    if (steps.length > 8) break
  }
  const last = steps[steps.length - 1]
  if (!last || last.width !== targetWidth || last.height !== targetHeight) {
    steps.push({ width: targetWidth, height: targetHeight })
  }
  return steps
}

export function drawScaled(ctx, source, sx, sy, sw, sh, targetWidth, targetHeight) {
  const steps = scaleSteps(sw, sh, targetWidth, targetHeight)
  if (steps.length === 1) {
    ctx.drawImage(source, sx, sy, sw, sh, 0, 0, targetWidth, targetHeight)
    return steps
  }
  let current = source
  let crop = { x: sx, y: sy, width: sw, height: sh }
  for (const step of steps) {
    const canvas = document.createElement('canvas')
    canvas.width = step.width
    canvas.height = step.height
    const next = canvas.getContext('2d', { alpha: true, colorSpace: 'srgb' })
    next.imageSmoothingEnabled = true
    next.imageSmoothingQuality = 'high'
    next.drawImage(current, crop.x, crop.y, crop.width, crop.height, 0, 0, step.width, step.height)
    current = canvas
    crop = { x: 0, y: 0, width: step.width, height: step.height }
  }
  ctx.drawImage(current, 0, 0)
  return steps
}
