#!/usr/bin/env node
/**
 * Copy the SDK runtime files to a folder the host page can serve.
 *
 *   halo-compress-copy-assets public/halo-compress
 */
import { cp, mkdir } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = dirname(fileURLToPath(import.meta.url))
const target = resolve(process.argv[2] || 'public/halo-compress')

await mkdir(target, { recursive: true })
for (const name of ['codecs', 'halo-compress-core', 'heic-to.js']) {
  await cp(join(root, name), join(target, name), { recursive: true })
}

console.log(`已复制到 ${target}`)
