/** Errors that must stop the file instead of falling through to another encoder. */

export const HARD_STOP_MESSAGES = new Set([
  '编码超时',
  'PNG 处理超时',
  '图像分析超时',
])

export function cancelledError() {
  return new DOMException('已取消', 'AbortError')
}

export function isCancelledError(error) {
  return error?.name === 'AbortError'
}

export function isHardStopError(error) {
  return isCancelledError(error) || HARD_STOP_MESSAGES.has(error?.message)
}
