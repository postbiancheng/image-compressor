/** Page-relative so a subpath or file:// dist/ still finds the wasm glue. */
export function resolveHaloCompressWasmUrl(pageHref) {
  return new URL('halo-compress-core/halo_compress_core.js', pageHref).href
}
