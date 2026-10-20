import { mkdir, readFile, writeFile } from 'node:fs/promises'

const index = await readFile('dist/index.html', 'utf8')
const scriptMatch = index.match(/src="\.\/(assets\/[^"]+\.js)"/)
const styleMatch = index.match(/href="\.\/(assets\/[^"]+\.css)"/)
if (!scriptMatch) throw new Error('未找到构建后的应用脚本')

const [appScript, codecScript, heicScript, style] = await Promise.all([
  readFile(`dist/${scriptMatch[1]}`, 'utf8'),
  readFile('dist/embedded-codecs.js', 'utf8'),
  readFile('dist/heic-to.js', 'utf8'),
  styleMatch ? readFile(`dist/${styleMatch[1]}`, 'utf8') : Promise.resolve(''),
])
const safeScript = (value) => value.replace(/<\/script/gi, '<\\/script')

const html = `<!doctype html>
<html lang="zh-CN"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><meta name="theme-color" content="#409eff"><title>轻压 · 图片压缩</title><style>${style}</style></head><body><div id="app"></div><script>${safeScript(codecScript)}</script><script>${safeScript(heicScript)}</script><script>${safeScript(appScript)}</script></body></html>`
await mkdir('standalone', { recursive: true })
await writeFile('轻压-双击离线版.html', html, 'utf8')
await writeFile('standalone/index.html', html, 'utf8')
