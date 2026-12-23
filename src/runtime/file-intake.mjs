import { extensionOf } from '../compress/output-policy.mjs'

export const supportedExtensions = ['jpg', 'jpeg', 'png', 'webp', 'gif', 'svg', 'avif', 'heic', 'heif']
export const acceptedAttribute = supportedExtensions.map((extension) => `.${extension}`).join(',')

const imageMime = /^image\/(jpeg|png|webp|gif|svg|avif|heic|heif)$/i

export function isSupported(file) {
  return supportedExtensions.includes(extensionOf(file)) || imageMime.test(file.type)
}

export function isHeic(file) {
  return ['heic', 'heif'].includes(extensionOf(file)) || /^image\/hei[cf]$/i.test(file.type)
}

export function isGif(file) {
  return extensionOf(file) === 'gif' || file.type === 'image/gif'
}

export function isSvg(file) {
  return extensionOf(file) === 'svg' || file.type === 'image/svg+xml'
}

export function fileKey(file) {
  return `${file.name}-${file.size}-${file.lastModified}`
}

/** Unsupported files are counted. Duplicates of files already queued are dropped. */
export function filesToAdd(existingItems, incoming) {
  const allFiles = Array.from(incoming || []).filter(Boolean)
  const candidates = allFiles.filter(isSupported)
  const skipped = allFiles.length - candidates.length
  const existing = new Set((existingItems || []).map((item) => fileKey(item.file)))
  const additions = []
  candidates.forEach((file) => {
    const key = fileKey(file)
    if (existing.has(key)) return
    existing.add(key)
    additions.push(file)
  })
  return { skipped, additions }
}

const readEntries = (reader) => new Promise((resolve, reject) => reader.readEntries(resolve, reject))

export async function readEntryFiles(entry) {
  if (entry.isFile) return new Promise((resolve, reject) => entry.file(resolve, reject))
  if (!entry.isDirectory) return []
  const reader = entry.createReader()
  const entries = []
  let batch = []
  do {
    batch = await readEntries(reader)
    entries.push(...batch)
  } while (batch.length)
  const nested = await Promise.all(entries.map(readEntryFiles))
  return nested.flat(Infinity)
}

export async function readHandleFiles(handle) {
  if (handle.kind === 'file') return handle.getFile()
  const nested = []
  for await (const child of handle.values()) nested.push(await readHandleFiles(child))
  return nested.flat(Infinity)
}

export async function collectDroppedFiles(items) {
  const dropped = []
  for (const item of items || []) {
    try {
      if (item.getAsFileSystemHandle) {
        const handle = await item.getAsFileSystemHandle()
        if (handle) dropped.push(await readHandleFiles(handle))
      } else if (item.webkitGetAsEntry) {
        const entry = item.webkitGetAsEntry()
        if (entry) dropped.push(await readEntryFiles(entry))
      } else {
        const file = item.getAsFile?.()
        if (file) dropped.push(file)
      }
    } catch {
      const file = item.getAsFile?.()
      if (file) dropped.push(file)
    }
  }
  return dropped.flat(Infinity)
}
