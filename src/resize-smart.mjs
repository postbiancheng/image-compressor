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
