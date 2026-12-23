/**
 * Build the reusable compressor SDK and copy the static codec assets beside it.
 * Host apps serve dist-sdk/ and import halo-compress.mjs. The same folder is the npm package.
 */
import { spawnSync } from 'node:child_process'
import { access, chmod, cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'

const required = [
  'public/codecs/encoder-worker.js',
  'public/codecs/png/png-worker.js',
  'public/codecs/halo-compress-worker.js',
  'public/halo-compress-core/halo_compress_core.js',
  'public/halo-compress-core/halo_compress_core_bg.wasm',
  'public/heic-to.js',
]

for (const file of required) {
  try {
    await access(file)
  } catch {
    throw new Error(`缺少 ${file}。请先运行 npm run codecs:sync，并确认 public/halo-compress-core/ 已提交。`)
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
await cp('public/halo-compress-core', 'dist-sdk/halo-compress-core', { recursive: true })
await cp('public/heic-to.js', 'dist-sdk/heic-to.js')
await cp('LICENSE', 'dist-sdk/LICENSE')
await cp('docs/sdk.md', 'dist-sdk/README.md')
await cp('sdk/THIRD-PARTY.md', 'dist-sdk/THIRD-PARTY.md')
await cp('examples/sdk-host.html', 'dist-sdk/example.html')
await cp('sdk/copy-assets.mjs', 'dist-sdk/copy-assets.mjs')
await chmod('dist-sdk/copy-assets.mjs', 0o755)

const rootPackage = JSON.parse(await readFile('package.json', 'utf8'))
const sdkPackage = JSON.parse(await readFile('sdk/npm-package.json', 'utf8'))
sdkPackage.version = rootPackage.version
await writeFile('dist-sdk/package.json', `${JSON.stringify(sdkPackage, null, 2)}\n`)

const bundle = await readFile('dist-sdk/halo-compress.mjs', 'utf8')
if (bundle.includes('data:text/javascript') || !bundle.includes('codecs/encoder-worker.js') || !bundle.includes('import.meta.url')) {
  throw new Error('SDK 打包结果没有保留相对资源路径')
}
await access('dist-sdk/README.md')
await access('dist-sdk/example.html')
await access('dist-sdk/package.json')
await access('dist-sdk/copy-assets.mjs')
