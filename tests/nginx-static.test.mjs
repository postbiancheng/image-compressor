import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const conf = await readFile(new URL('../nginx.conf', import.meta.url), 'utf8')

function locationBlocks(source) {
  const blocks = []
  const re = /location\s+([^{]+)\{/g
  for (const match of source.matchAll(re)) {
    const open = match.index + match[0].length - 1
    let depth = 0
    let end = open
    for (; end < source.length; end += 1) {
      if (source[end] === '{') depth += 1
      else if (source[end] === '}') {
        depth -= 1
        if (depth === 0) break
      }
    }
    blocks.push({
      header: match[1].replace(/\s+/g, ' ').trim(),
      body: source.slice(open + 1, end),
    })
  }
  return blocks
}

function block(header) {
  const found = locationBlocks(conf).find((item) => item.header === header)
  assert.ok(found, `missing location ${header}`)
  return found.body
}

function assertStatic(header) {
  const body = block(header)
  assert.match(body, /try_files\s+\$uri\s+=404\s*;/)
  assert.equal(body.includes('index.html'), false)
}

test('mjs and wasm MIME types are set in nginx.conf and ignore mime.types', () => {
  for (const [header, mime] of [
    ['~* \\.mjs$', 'text/javascript'],
    ['~* \\.wasm$', 'application/wasm'],
  ]) {
    const body = block(header)
    assert.match(body, /types\s*\{\s*\}/)
    assert.match(body, new RegExp(`default_type\\s+${mime.replace('/', '\\/')}`))
    assertStatic(header)
  }
  assert.match(conf, /gzip_types[\s\S]*text\/javascript/)
  assert.match(conf, /gzip_types[\s\S]*application\/wasm/)
})

test('codec and core directories 404 when a file is missing', () => {
  assertStatic('/codecs/')
  assertStatic('/halo-compress-core/')
  assertStatic('/assets/')
  const spa = block('/')
  assert.match(spa, /try_files\s+\$uri\s+\$uri\/\s+\/index\.html\s*;/)
})
