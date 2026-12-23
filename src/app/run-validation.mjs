/** Returns the warning shown before a batch starts, or an empty string. */

export function compressionWarning({ sizeMode, maxEdge, cropRatioW, cropRatioH, cropWidth, cropHeight }) {
  if (['custom', 'width', 'height', 'short', 'long'].includes(sizeMode) && (!Number.isInteger(Number(maxEdge)) || Number(maxEdge) < 64 || Number(maxEdge) > 16384)) {
    return '请输入 64–16384 之间的整数像素值'
  }
  if (sizeMode === 'crop-ratio' && (!(Number(cropRatioW) > 0) || !(Number(cropRatioH) > 0))) {
    return '请填写有效的裁剪比例'
  }
  if (sizeMode === 'crop-size' && (![cropWidth, cropHeight].every((value) => Number.isInteger(Number(value)) && Number(value) >= 64 && Number(value) <= 16384))) {
    return '请填写 64–16384 之间的裁剪宽高'
  }
  return ''
}
