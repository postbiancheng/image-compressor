import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

// Docker `npm ci` copies only package.json before the source tree, and the
// image has no .git. Skip quietly so the image build does not need git.
if (!fs.existsSync(path.join(root, '.git'))) {
  process.exit(0)
}

const result = spawnSync('git', ['config', 'core.hooksPath', '.githooks'], {
  cwd: root,
  stdio: 'inherit',
})

if (result.status !== 0) {
  console.error('无法设置 git config core.hooksPath .githooks')
  process.exit(result.status ?? 1)
}
