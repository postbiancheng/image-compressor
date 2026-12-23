import { isHeic } from './file-intake.mjs'
import { paletteMeanChannelError } from '../compress/encode-decisions.mjs'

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

export const HEIC_DECODER_MISSING = '这个浏览器不能解码 HEIC / HEIF，且页面上的 HEIC 解码器未加载。请刷新页面，或改用 Safari，或先在相册中导出为 JPG。'
export const HEIC_DECODE_FAILED = 'HEIC / HEIF 解码失败。多数桌面浏览器不能解码这类照片，请改用 Safari，或先在相册中导出为 JPG 后再压缩。'

async function readHeic(file, env) {
  if (env.hasCreateImageBitmap && env.createImageBitmap) {
    try {
      const bitmap = await env.createImageBitmap(file)
      if (bitmap && (bitmap.width || bitmap.naturalWidth)) return bitmap
    } catch {
      // The browser has no HEIC decoder. The bundled worker decoder is next.
    }
  }
  if (!env.heicTo) throw new Error(HEIC_DECODER_MISSING)
  try {
    const bitmap = await env.heicTo({ blob: file, type: 'bitmap' })
    if (!bitmap) throw new Error(HEIC_DECODE_FAILED)
    return bitmap
  } catch (error) {
    if (error?.message === HEIC_DECODER_MISSING || error?.message === HEIC_DECODE_FAILED) throw error
    throw new Error(HEIC_DECODE_FAILED)
  }
}

export async function readBitmap(file, env = browserBitmapEnv()) {
  if (isHeic(file)) return readHeic(file, env)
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
