import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const expectedBindgen = '0.2.129'

const version = spawnSync('wasm-bindgen', ['--version'], { encoding: 'utf8' })
const reported = `${version.stdout || ''}${version.stderr || ''}`.trim()
if (version.status !== 0 || !reported.includes(expectedBindgen)) {
  console.error(`需要 wasm-bindgen-cli ${expectedBindgen}，当前是：${reported || '未安装'}`)
  console.error('安装后重新运行 npm run core:build，并把 public/halo-compress-core/ 一并提交。')
  process.exit(1)
}

const env = {
  ...process.env,
  RUSTFLAGS: [`--remap-path-prefix ${root}=/halo-compress`, process.env.RUSTFLAGS].filter(Boolean).join(' '),
}

function run(command, args) {
  const result = spawnSync(command, args, { cwd: root, env, stdio: 'inherit' })
  if (result.status !== 0) process.exit(result.status ?? 1)
}

run('cargo', [
  'build',
  '--release',
  '--locked',
  '--target',
  'wasm32-unknown-unknown',
  '--manifest-path',
  'rust-core/Cargo.toml',
])
run('wasm-bindgen', [
  '--target',
  'web',
  '--out-dir',
  'public/halo-compress-core',
  'rust-core/target/wasm32-unknown-unknown/release/halo_compress_core.wasm',
])
