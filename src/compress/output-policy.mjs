/** Container and download decisions shared by the UI and tests. */

export function extensionOf(file) {
  return (file.name.match(/\.([^.]+)$/)?.[1] || '').toLowerCase()
}

/** Actual file container. HEIC and GIF stay themselves; they are not JPEG. */
export function containerFormat(file) {
  const extension = extensionOf(file)
  const type = file.type || ''
  if (extension === 'jpg' || extension === 'jpeg' || type === 'image/jpeg') return 'jpg'
  if (extension === 'png' || type === 'image/png') return 'png'
  if (extension === 'webp' || type === 'image/webp') return 'webp'
  if (extension === 'avif' || type === 'image/avif') return 'avif'
  if (extension === 'svg' || type === 'image/svg+xml') return 'svg'
  if (extension === 'gif' || type === 'image/gif') return 'gif'
  if (extension === 'heif' || type === 'image/heif') return 'heif'
  if (extension === 'heic' || type === 'image/heic') return 'heic'
  return ''
}

/** Output chosen for “原格式”. GIF and HEIC/HEIF still become JPEG. */
export function outputForOriginalFile(file) {
  const container = containerFormat(file)
  if (container === 'jpg' || container === 'png' || container === 'webp' || container === 'avif' || container === 'svg') return container
  return 'jpg'
}

export function extensionFor(output) {
  if (output === 'webp' || output === 'png' || output === 'avif' || output === 'svg' || output === 'gif') return output
  return 'jpg'
}

export function nameFor(file, output) {
  return `${file.name.replace(/\.[^.]+$/, '')}.${extensionFor(output)}`
}

/**
 * Keep the original bytes only when the container already matches the target
 * and the re-encode is not smaller. HEIC/GIF named as .jpg must not take this path.
 */
export function keepOriginalIfNotSmaller(file, encoded, { unchanged, targetOutput }) {
  if (!unchanged || !encoded) return encoded
  if (containerFormat(file) !== targetOutput) return encoded
  return encoded.size >= file.size ? file : encoded
}
