import { performance } from 'node:perf_hooks'
import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

function buffer(width, height, kind) {
  const data = new Uint8Array(width * height * 4)
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const offset = (y * width + x) * 4
      let pixel
      if (kind === 'flat') pixel = [40, 90, 160, 255]
      else if (kind === 'edges') pixel = x % 8 < 4 ? [0, 0, 0, 255] : [255, 255, 255, 255]
      else {
        const v = (x * 17 ^ y * 31) & 255
        pixel = [v, (v * 3) & 255, (v * 5) & 255, 255]
      }
      data.set(pixel, offset)
    }
  }
  return data
}

// Current Halo图压 quality scan: about 8000 pixels, three channels, absolute difference.
function baselinePaletteScan(pixels) {
  const stride = Math.max(4, Math.floor(pixels.length / 4 / 8000) * 4)
  let sum = 0
  let count = 0
  for (let index = 0; index < pixels.length; index += stride) {
    for (let channel = 0; channel < 3; channel += 1) {
      sum += Math.abs(pixels[index + channel] - pixels[index + channel])
      count += 1
    }
  }
  return sum / count
}

function timeJs(kind, width, height) {
  const data = buffer(width, height, kind)
  const rounds = 5
  baselinePaletteScan(data)
  let elapsed = 0
  for (let round = 0; round < rounds; round += 1) {
    const start = performance.now()
    baselinePaletteScan(data)
    elapsed += performance.now() - start
  }
  const heap = process.memoryUsage().heapUsed
  console.log(`js-palette\t${kind}\t${width}x${height}\t${(elapsed / rounds).toFixed(3)}\theap ${heap}`)
}

const cases = [
  ['flat', 1920, 1080],
  ['edges', 1920, 1080],
  ['noise', 1920, 1080],
  ['flat', 2436, 1119],
]

console.log('runtime\tkind\tsize\tms')
for (const [kind, width, height] of cases) timeJs(kind, width, height)

const native = spawnSync('cargo', ['run', '--release', '--quiet', '--manifest-path', 'rust-core/Cargo.toml', '--bin', 'bench'], {
  cwd: root,
  encoding: 'utf8',
  env: { ...process.env, PATH: `${process.env.HOME}/.cargo/bin:${process.env.PATH}` },
})
if (native.stdout) process.stdout.write(native.stdout)
if (native.status !== 0) {
  console.error(native.stderr)
  process.exit(native.status || 1)
}

try {
  const wasm = require(path.join(root, 'rust-core/pkg-node/halo_compress_core.js'))
  for (const [kind, width, height] of cases) {
    const data = buffer(width, height, kind)
    const rounds = 5
    wasm.analyzeImage(data, width, height).free()
    let elapsed = 0
    let analysis
    for (let round = 0; round < rounds; round += 1) {
      const start = performance.now()
      analysis = wasm.analyzeImage(data, width, height)
      elapsed += performance.now() - start
    }
    console.log(`wasm-node\t${kind}\t${width}x${height}\t${(elapsed / rounds).toFixed(3)}\t${analysis.imageType}\tsampled ${analysis.sampledPixels}`)
    analysis.free()
  }
} catch (error) {
  console.error('wasm-node skipped:', error.message)
}
