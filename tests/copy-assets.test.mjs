import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtemp, mkdir, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { cp } from 'node:fs/promises'

test('halo-compress-copy-assets copies runtime files next to the package', async () => {
  const root = await mkdtemp(join(tmpdir(), 'halo-compress-sdk-'))
  const pkg = join(root, 'pkg')
  const target = join(root, 'public', 'halo-compress')
  await mkdir(join(pkg, 'codecs'), { recursive: true })
  await mkdir(join(pkg, 'halo-compress-core'), { recursive: true })
  await writeFile(join(pkg, 'codecs', 'encoder-worker.js'), 'worker')
  await writeFile(join(pkg, 'halo-compress-core', 'halo_compress_core_bg.wasm'), 'wasm')
  await writeFile(join(pkg, 'heic-to.js'), 'heic')
  await cp(new URL('../sdk/copy-assets.mjs', import.meta.url), join(pkg, 'copy-assets.mjs'))

  const result = spawnSync(process.execPath, [join(pkg, 'copy-assets.mjs'), target], { encoding: 'utf8' })
  assert.equal(result.status, 0, result.stderr)
  assert.equal(await readFile(join(target, 'codecs', 'encoder-worker.js'), 'utf8'), 'worker')
  assert.equal(await readFile(join(target, 'halo-compress-core', 'halo_compress_core_bg.wasm'), 'utf8'), 'wasm')
  assert.equal(await readFile(join(target, 'heic-to.js'), 'utf8'), 'heic')
})
