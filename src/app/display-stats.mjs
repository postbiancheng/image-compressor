/** Byte, progress, and per-file result labels shown in the list. */

export function formatBytes(bytes = 0) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10240 ? 1 : 0)} KB`
  return `${(bytes / 1024 / 1024).toFixed(bytes < 10 * 1024 * 1024 ? 2 : 1)} MB`
}

export function formatElapsed(value) {
  return value < 10 ? value.toFixed(1) : String(Math.round(value))
}

export function formatProgress({ stageLabel, currentName, index, totalFiles, elapsed }) {
  const total = Math.max(totalFiles, 1)
  return `${stageLabel || '正在压缩'} ${currentName} · 第 ${index + 1}/${total} 张 · 已用 ${formatElapsed(elapsed)} 秒`
}

export function resultChangeLabel(resultSize, originalSize) {
  if (resultSize < originalSize) return `节省 ${Math.round((1 - resultSize / originalSize) * 100)}%`
  if (resultSize === originalSize) return '保持原图'
  return `增大 ${Math.round((resultSize / originalSize - 1) * 100)}%`
}

export function resultChangeClass(resultSize, originalSize) {
  return resultSize <= originalSize ? 'saved' : 'increased'
}

export function batchSummaryLabel(saving) {
  return saving > 0 ? `共节省 ${saving}%` : '处理完成'
}
