import { uniqueDownloadName } from './batch-results.mjs'

export function zipEntries(items) {
  const usedNames = new Set()
  return (items || []).map((item) => ({
    name: uniqueDownloadName(usedNames, item.result.name),
    blob: item.result.blob,
  }))
}

function browserDownloadEnv() {
  return {
    createObjectURL: (blob) => URL.createObjectURL(blob),
    revokeObjectURL: (url) => URL.revokeObjectURL(url),
    createElement: (tag) => document.createElement(tag),
    // Called as a method. A bare setTimeout loses its window receiver and throws.
    setTimeout: (fn, delay) => setTimeout(fn, delay),
  }
}

export function triggerDownload(blob, name, env = browserDownloadEnv()) {
  const url = env.createObjectURL(blob)
  const anchor = env.createElement('a')
  anchor.href = url
  anchor.download = name
  anchor.click()
  env.setTimeout(() => env.revokeObjectURL(url), 1200)
}
