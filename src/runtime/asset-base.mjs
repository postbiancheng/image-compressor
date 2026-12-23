/** Resolve the folder that holds codecs/, halo-compress-core/, and heic-to.js. */

export function withTrailingSlash(href) {
  const value = String(href || '')
  if (!value) return ''
  return value.endsWith('/') ? value : `${value}/`
}

function looksAbsolute(value) {
  return /^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(value) || value.startsWith('//')
}

export function resolveAssetBase(assetBase, pageHref) {
  const page = pageHref || globalThis.location?.href || ''
  if (assetBase) {
    const raw = String(assetBase)
    if (!page && !looksAbsolute(raw)) {
      throw new Error('相对路径的 assetBase 需要页面地址')
    }
    return withTrailingSlash(new URL(raw, page || raw).href)
  }
  if (!page) throw new Error('压缩器需要 assetBase')
  return withTrailingSlash(new URL('./', page).href)
}

export function assetUrl(assetBase, path, pageHref) {
  return new URL(path, resolveAssetBase(assetBase, pageHref)).href
}
