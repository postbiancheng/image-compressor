/** Scan a GIF container for frame count. LZW data is skipped, not decoded. */

export const GIF_FIRST_FRAME_NOTICE = '动图只保留了第一帧'
export const GIF_KEPT_NOTICE = '已保留原 GIF 动图'

function skipSubBlocks(data, offset) {
  while (offset < data.length) {
    const size = data[offset]
    offset += 1
    if (size === 0) return offset
    if (offset + size > data.length) return -1
    offset += size
  }
  return -1
}

export function inspectGif(bytes) {
  const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || [])
  if (data.length < 13) return { gif: false, frames: 0, animated: false, uncertain: false }
  const header = String.fromCharCode(data[0], data[1], data[2], data[3], data[4], data[5])
  if (header !== 'GIF87a' && header !== 'GIF89a') return { gif: false, frames: 0, animated: false, uncertain: false }
  let offset = 13
  if (data[10] & 0x80) {
    const colors = 3 * (2 << (data[10] & 7))
    if (offset + colors > data.length) return { gif: true, frames: 0, animated: false, uncertain: true }
    offset += colors
  }
  let frames = 0
  while (offset < data.length) {
    const marker = data[offset]
    if (marker === 0x3b) return { gif: true, frames, animated: frames > 1, uncertain: false }
    if (marker === 0x21) {
      offset += 2
      const next = skipSubBlocks(data, offset)
      if (next < 0) return { gif: true, frames, animated: frames > 1 || frames >= 1, uncertain: true }
      offset = next
      continue
    }
    if (marker === 0x2c) {
      if (offset + 10 > data.length) return { gif: true, frames, animated: true, uncertain: true }
      const local = data[offset + 9]
      offset += 10
      if (local & 0x80) {
        const colors = 3 * (2 << (local & 7))
        if (offset + colors > data.length) return { gif: true, frames, animated: true, uncertain: true }
        offset += colors
      }
      if (offset >= data.length) return { gif: true, frames, animated: true, uncertain: true }
      offset += 1
      const next = skipSubBlocks(data, offset)
      if (next < 0) return { gif: true, frames, animated: true, uncertain: true }
      offset = next
      frames += 1
      continue
    }
    return { gif: true, frames, animated: frames > 1 || frames >= 1, uncertain: true }
  }
  return { gif: true, frames, animated: frames > 1 || frames >= 1, uncertain: true }
}

/** True when a GIF may contain more than the first frame, so we must not imply the animation survived. */
export function gifDropsAnimation(info) {
  return Boolean(info?.gif && info.frames >= 1 && (info.animated || info.uncertain))
}
