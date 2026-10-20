/** Page-relative so a subpath or file:// dist/ still finds the wasm glue. */
export function resolveQingyaWasmUrl(pageHref) {
  return new URL('qingya-core/qingya_core.js', pageHref).href
}
