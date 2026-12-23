/**
 * Build the reusable compressor SDK and copy the static codec assets beside it.
 * Host apps serve dist-sdk/ and import qingya.mjs.
 */
import { spawnSync } from 'node:child_process'
import { access, cp, mkdir, readFile, rm } from 'node:fs/promises'

const required = [
  'public/codecs/encoder-worker.js',
  'public/codecs/png/png-worker.js',
  'public/codecs/qingya-worker.js',
  'public/qingya-core/qingya_core.js',
  'public/qingya-core/qingya_core_bg.wasm',
  'public/heic-to.js',
]

for (const file of required) {
  try {
    await access(file)
  } catch {
    throw new Error(`缺少 ${file}。请先运行 npm run codecs:sync，并确认 public/qingya-core/ 已提交。`)
  }
}

await rm('dist-sdk', { recursive: true, force: true })
await mkdir('dist-sdk', { recursive: true })

const build = spawnSync(process.execPath, [
  'node_modules/vite/bin/vite.js',
  'build',
  '--config',
  'vite.sdk.config.mjs',
], { stdio: 'inherit' })
if (build.status) process.exit(build.status || 1)

await cp('public/codecs', 'dist-sdk/codecs', { recursive: true })
await cp('public/qingya-core', 'dist-sdk/qingya-core', { recursive: true })
await cp('public/heic-to.js', 'dist-sdk/heic-to.js')
await cp('LICENSE', 'dist-sdk/LICENSE')
await cp('docs/sdk.md', 'dist-sdk/README.md')
await cp('examples/sdk-host.html', 'dist-sdk/example.html')

const bundle = await readFile('dist-sdk/qingya.mjs', 'utf8')
if (bundle.includes('data:text/javascript') || !bundle.includes('codecs/encoder-worker.js') || !bundle.includes('import.meta.url')) {
  throw new Error('SDK 打包结果没有保留相对资源路径')
}
await access('dist-sdk/README.md')
await access('dist-sdk/example.html')
