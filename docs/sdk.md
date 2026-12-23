# 浏览器 SDK

Halo图压的压缩能力可以单独接到其他页面。Halo图压页面本身也走同一套 `createCompressor`。

这是浏览器接口，需要页面环境、Canvas 和 Worker。图片在当前浏览器里压缩，不经过服务器。

## 打包

```bash
npm run codecs:sync
npm run build:sdk
```

`npm run build:sdk` 生成 `dist-sdk/`，并把这份说明复制成 `dist-sdk/README.md`。把整个目录放到宿主项目能访问的静态路径，例如 `/vendor/halo-compress/`。宿主页面和这些文件需要同源，因为 Worker 和 WASM 都从这里加载。

目录内容：

- `halo-compress.mjs`
- `codecs/`
- `halo-compress-core/`
- `heic-to.js`
- `LICENSE`
- `README.md`
- `THIRD-PARTY.md`
- `example.html`
- `package.json`
- `copy-assets.js`

服务器需要把 `.mjs` 当作 JavaScript 提供，把 `.wasm` 当作 `application/wasm` 提供。本仓库的 `nginx.conf` 已经这样配置。

不传 `assetBase` 时，打包后的 `halo-compress.mjs` 从自己所在目录加载 `codecs/`、`halo-compress-core/` 和 `heic-to.js`。如果脚本地址和这些文件不在同一目录，再传入 `assetBase`。

也可以直接引用仓库里的 `src/sdk/index.mjs`。这时默认从当前页面目录查找上述资源。

## 通过 npm 安装

页面工程继续保持私有。对外发布的是 `dist-sdk/` 这个浏览器包，包名是 `@postbiancheng/halo-compress`。

```bash
npm install @postbiancheng/halo-compress
npx halo-compress-copy-assets public/halo-compress
```

`halo-compress-copy-assets` 会把 `codecs/`、`halo-compress-core/` 和 `heic-to.js` 复制到目标目录。页面或打包器从 npm 包导入接口，编码器仍从同源静态目录加载：

```js
import { createCompressor } from '@postbiancheng/halo-compress'

const compressor = createCompressor({
  assetBase: '/halo-compress/',
})
```

打包器会把 `halo-compress.mjs` 编进页面脚本，所以这里必须传 `assetBase`。不要依赖包文件自己的地址。

发布走 GitHub Actions。把 `package.json` 版本改成要发布的版本并提交后，推送同名标签，例如版本 `1.1.2` 对应 `v1.1.2`。`.github/workflows/publish.yml` 会检查、打包并用可信发布把 `dist-sdk/` 发到 `@postbiancheng/halo-compress`。这个版本如果已经在 npm 上，就跳过。

第一次启用前，需要在 npm 的 `@postbiancheng/halo-compress` 设置里添加 GitHub Actions 可信发布：仓库 `postbiancheng/image-compressor`，工作流文件 `publish.yml`，并允许 `npm publish`。本仓库不保存 npm 写入令牌。

## 调用

```js
import { createCompressor } from '/vendor/halo-compress/halo-compress.mjs'

const compressor = createCompressor({
  assetBase: '/vendor/halo-compress/',
})

const result = await compressor.compress(file, {
  mode: 'smart',
  format: 'original',
})

// result.blob 是压缩结果，result.name 是建议文件名
compressor.dispose()
```

`file` 使用浏览器的 `File` 或带文件名的 `Blob`。用完后调用 `dispose()`，释放 Worker。

可运行的页面示例是打包目录里的 `example.html`。源码里的对应文件是 `examples/sdk-host.html`。

## 参数

`compress(file, options)` 的第二个参数：

| 参数 | 默认 | 说明 |
| --- | --- | --- |
| `mode` | `smart` | `smart` 智能压缩，`level` 档位，`custom` 自定义 |
| `level` | `3` | 档位模式使用 1 到 5 |
| `format` | `original` | `original`、`jpg`、`png`、`webp`、`avif`、`svg`。`jpeg` 与 `jpg` 相同 |
| `quality` | `85` | 自定义模式的 JPEG / WebP 质量 |
| `pngColors` | `128` | 自定义调色板色数 |
| `pngDither` | `0.5` | 自定义抖色强度 |
| `pngEncoder` | `pngcrush` | 自定义 PNG。`pngcrush` 为无损，`oxipng` 为调色板压缩 |
| `extreme` | `false` | 自定义 PNG 使用更强的压缩 |
| `jpeg` | 见下表 | 自定义 JPEG 参数 |
| `webp` | 见下表 | 自定义 WebP 参数 |
| `avif` | 见下表 | 自定义 AVIF 参数 |
| `sizeMode` | `original` | 输出尺寸，取值与页面相同 |
| `maxEdge` | `1920` | `custom`、`width`、`height`、`short`、`long` 使用的像素值，范围 64 到 16384 |
| `cropRatioW` / `cropRatioH` | `16` / `9` | `crop-ratio` 的裁剪比例 |
| `cropWidth` / `cropHeight` | `1920` / `1080` | `crop-size` 的裁剪宽高，范围 64 到 16384 |
| `jpgBackground` | `#ffffff` | 透明图转 JPG 时的填充色 |
| `keepGifOriginal` | `false` | 为真时保留原 GIF |
| `signal` | 无 | `AbortSignal`，用来取消当前压缩 |
| `onProgress` | 无 | `(label, fraction) => {}`。`fraction` 从 0 到 1 |

`sizeMode` 可选：`original`、`custom`（最长边）、`width`、`height`、`short`、`long`、`crop-ratio`、`crop-size`。

自定义编码器参数：

| 参数 | 默认 | 说明 |
| --- | --- | --- |
| `jpeg.progressive` | `true` | 渐进式扫描 |
| `jpeg.optimize` | `true` | 优化霍夫曼表 |
| `jpeg.trellis` | `true` | Trellis 量化 |
| `jpeg.trellisLoops` | `3` | Trellis 迭代次数 |
| `webp.method` | `4` | WebP 编码方法 |
| `webp.lossless` | `false` | 无损 WebP |
| `webp.sharpYuv` | `false` | 更锐的色彩转换 |
| `avif.quality` | `50` | 自定义 AVIF 质量 |
| `avif.speed` | `6` | 自定义 AVIF 速度 |

智能压缩和档位模式使用各自的固定规则，不读取 `quality` 和上面这些编码器参数。规则见源码仓库里的 `docs/compression.md`。

## 返回值

| 字段 | 说明 |
| --- | --- |
| `blob` | 压缩结果 |
| `name` | 建议文件名 |
| `originalSize` | 原文件大小 |
| `size` | 结果大小 |
| `keptOriginal` | 是否保留了原文件 |
| `notice` | 提示，例如多帧 GIF 只保留了第一帧 |

结果不比原文件小、并且格式没有变化时，`keptOriginal` 为真，`blob` 仍是原文件。

## 批量、进度和取消

```js
const controller = new AbortController()

const results = await compressor.compressAll(files, {
  mode: 'level',
  level: 4,
  format: 'webp',
}, {
  signal: controller.signal,
  onFileStart(file, index, total) {},
  onProgress(label, fraction, index, total) {},
  onFileDone(result, index, total) {},
})
```

`compressAll` 按顺序压缩。取消后，当前这张会以 `AbortError` 失败。

## 格式说明

- 支持 JPG、PNG、WebP、GIF、SVG、AVIF、HEIC / HEIF。
- `format: 'original'` 时，GIF、HEIC / HEIF 输出 JPG。
- 多帧 GIF 默认只保留第一帧，并在 `notice` 里说明。设置 `keepGifOriginal: true` 可以留下原 GIF。
- 浏览器解不了 HEIC 时会失败。可改用 Safari，或先导出为 JPG。
- `format: 'svg'` 只接受 SVG 输入。
