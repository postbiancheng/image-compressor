import { resolveAssetBase } from './asset-base.mjs'

const pending = new Map()

export function heicDecoderUrl(assetBase, pageHref) {
  return new URL('heic-to.js', resolveAssetBase(assetBase, pageHref)).href
}

/** Load the optional HEIC decoder once. Missing files stay silent; decode reports them. */
export function ensureHeicDecoder(assetBase, env = globalThis) {
  if (env.HeicTo) return Promise.resolve()
  const doc = env.document
  if (!doc?.createElement || !doc.head) return Promise.resolve()
  const src = heicDecoderUrl(assetBase, env.location?.href)
  if (pending.has(src)) return pending.get(src)
  const task = new Promise((resolve) => {
    const script = doc.createElement('script')
    script.src = src
    script.async = true
    script.onload = () => resolve()
    script.onerror = () => resolve()
    doc.head.appendChild(script)
  })
  pending.set(src, task)
  return task
}

export function resetHeicDecoderCache() {
  pending.clear()
}
