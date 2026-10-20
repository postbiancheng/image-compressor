/**
 * Copy codec glue and WASM from node_modules into public/codecs.
 * Each codec is one static file. The app loads them by URL.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'

const copies = [
  ['node_modules/@squoosh-kit/mozjpeg/dist/wasm/mozjpeg-enc/mozjpeg_enc.js', 'public/codecs/mozjpeg/mozjpeg_enc.js'],
  ['node_modules/@squoosh-kit/mozjpeg/dist/wasm/mozjpeg-enc/mozjpeg_enc.wasm', 'public/codecs/mozjpeg/mozjpeg_enc.wasm'],
  ['node_modules/@squoosh-kit/webp/dist/wasm/webp/webp_enc.js', 'public/codecs/webp/webp_enc.js'],
  ['node_modules/@squoosh-kit/webp/dist/wasm/webp/webp_enc.wasm', 'public/codecs/webp/webp_enc.wasm'],
  ['node_modules/@squoosh-kit/avif/dist/wasm/avif-enc/avif_enc.js', 'public/codecs/avif/avif_enc.js'],
  ['node_modules/@squoosh-kit/avif/dist/wasm/avif-enc/avif_enc.wasm', 'public/codecs/avif/avif_enc.wasm'],
  ['node_modules/@squoosh-kit/imagequant/dist/index.browser.mjs', 'public/codecs/imagequant/index.browser.mjs'],
  ['node_modules/@squoosh-kit/imagequant/dist/wasm/imagequant/imagequant.js', 'public/codecs/imagequant/wasm/imagequant/imagequant.js'],
  ['node_modules/@squoosh-kit/imagequant/dist/wasm/imagequant/imagequant.wasm', 'public/codecs/imagequant/wasm/imagequant/imagequant.wasm'],
  ['node_modules/@squoosh-kit/oxipng/dist/index.browser.mjs', 'public/codecs/oxipng/index.browser.mjs'],
  ['node_modules/@squoosh-kit/oxipng/dist/wasm/oxipng/squoosh_oxipng.js', 'public/codecs/oxipng/wasm/oxipng/squoosh_oxipng.js'],
  ['node_modules/@squoosh-kit/oxipng/dist/wasm/oxipng/squoosh_oxipng_bg.wasm', 'public/codecs/oxipng/wasm/oxipng/squoosh_oxipng_bg.wasm'],
  ['node_modules/pngcrush-wasm/wasm/pngcrush.js', 'public/codecs/pngcrush/pngcrush.js'],
  ['node_modules/pngcrush-wasm/wasm/pngcrush.wasm', 'public/codecs/pngcrush/pngcrush.wasm'],
  ['node_modules/heic-to/dist/iife/heic-to.js', 'public/heic-to.js'],
]

for (const [from, to] of copies) {
  await mkdir(dirname(to), { recursive: true })
  await writeFile(to, await readFile(from))
}

const worker = await readFile('node_modules/pngcrush-wasm/wasm/worker.js', 'utf8')
const patched = worker.replace(
  "pngcrush.callMain([...extraArgs, 'input.png', 'output.png']);",
  "try { pngcrush.callMain([...extraArgs, 'input.png', 'output.png']); } catch { /* pngcrush reports success by exiting */ }",
)
if (patched === worker) throw new Error('未能给 PNGCrush worker 加上退出保护')
await writeFile('public/codecs/pngcrush/worker.js', patched)
