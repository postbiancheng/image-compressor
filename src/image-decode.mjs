import { isHeic } from './file-intake.mjs'
import { paletteMeanChannelError } from './encode-decisions.mjs'

function browserBitmapEnv() {
  return {
    get heicTo() { return window.HeicTo },
    get hasCreateImageBitmap() { return 'createImageBitmap' in window },
    createImageBitmap: (file) => createImageBitmap(file),
    Image,
    createObjectURL: (file) => URL.createObjectURL(file),
    revokeObjectURL: (url) => URL.revokeObjectURL(url),
  }
}

export async function readBitmap(file, env = browserBitmapEnv()) {
  if (isHeic(file)) {
    if (!env.heicTo) throw new Error('HEIC 解码器未加载')
    return env.heicTo({ blob: file, type: 'bitmap' })
  }
  if (env.hasCreateImageBitmap) {
    try {
      return await env.createImageBitmap(file)
    } catch {
      // SVG and a few browser-specific formats need the Image fallback.
    }
  }
  const image = new env.Image()
  const url = env.createObjectURL(file)
  image.src = url
  await image.decode()
  env.revokeObjectURL(url)
  return image
}

export const canvasBlob = (canvas, type, imageQuality) => new Promise((resolve, reject) => {
  canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('浏览器未能编码此图片')), type, imageQuality)
})

export const paintFrame = () => new Promise((resolve) => requestAnimationFrame(() => resolve()))

export async function paletteError(source, blob) {
  const bitmap = await createImageBitmap(blob)
  const canvas = document.createElement('canvas')
  canvas.width = bitmap.width
  canvas.height = bitmap.height
  const context = canvas.getContext('2d', { willReadFrequently: true })
  context.drawImage(bitmap, 0, 0)
  const output = context.getImageData(0, 0, canvas.width, canvas.height).data
  bitmap.close?.()
  return paletteMeanChannelError(source.data, output)
}

export async function decodeEncoded(blob) {
  const bitmap = await createImageBitmap(blob)
  const scratch = document.createElement('canvas')
  scratch.width = bitmap.width
  scratch.height = bitmap.height
  const context = scratch.getContext('2d', { willReadFrequently: true })
  context.drawImage(bitmap, 0, 0)
  bitmap.close?.()
  return context.getImageData(0, 0, scratch.width, scratch.height).data
}
