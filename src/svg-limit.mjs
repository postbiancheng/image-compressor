/** SVGO runs on the main thread, so oversized SVG input is refused. */
export const MAX_SVG_BYTES = 2 * 1024 * 1024

export function svgTooLarge(size) {
  return Number(size) > MAX_SVG_BYTES
}
