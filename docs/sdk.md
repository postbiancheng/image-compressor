# 浏览器 SDK

压缩核心在 `src/sdk/`。页面通过 `createCompressor` 调用，其他项目使用打包后的 `dist-sdk/qingya.mjs`。

## 打包

```bash
npm run codecs:sync
npm run build:sdk
```

`dist-sdk/` 需要整目录放到宿主能访问的静态路径，并且和宿主页面同源。目录内容：

- `qingya.mjs`
- `codecs/`
- `qingya-core/`
- `heic-to.js`
- `LICENSE`

也可以直接引用仓库里的 `src/sdk/index.mjs`。这时默认从当前页面目录查找 `codecs/` 和 `qingya-core/`。

## 调用

```js
import { createCompressor } from '/vendor/qingya/qingya.mjs'

const compressor = createCompressor({
  assetBase: '/vendor/qingya/',
})

const result = await compressor.compress(file, {
  mode: 'smart',
  level: 3,
  format: 'original',
})

compressor.dispose()
```

`compress` 的第二个参数：

| 参数 | 默认 | 说明 |
| --- | --- | --- |
| `mode` | `smart` | `smart`、`level` 或 `custom` |
| `level` | `3` | 档位 1 到 5 |
| `format` | `original` | `original`、`jpg`、`png`、`webp`、`avif`、`svg` |
| `quality` | `85` | 自定义模式的 JPEG / WebP 质量 |
| `pngColors` | `128` | 自定义调色板色数 |
| `pngDither` | `0.5` | 自定义抖色强度 |
| `pngEncoder` | `pngcrush` | 自定义 PNG：`pngcrush` 为无损，`oxipng` 为调色板压缩 |
| `jpeg` / `webp` / `avif` | 与页面默认值相同 | 自定义编码器参数 |
| `sizeMode` 和尺寸字段 | `original` | 与页面上的输出尺寸相同 |
| `jpgBackground` | `#ffffff` | 透明图转 JPG 时的填充色 |
| `keepGifOriginal` | `false` | 为真时保留原 GIF |
| `signal` | 无 | 取消当前压缩 |
| `onProgress` | 无 | `(label, fraction) => {}` |

返回值：

| 字段 | 说明 |
| --- | --- |
| `blob` | 压缩结果 |
| `name` | 建议文件名 |
| `originalSize` | 原文件大小 |
| `size` | 结果大小 |
| `keptOriginal` | 是否保留了原文件 |
| `notice` | 例如多帧 GIF 只保留第一帧 |

批量调用：

```js
const results = await compressor.compressAll(files, { mode: 'level', level: 4 })
```

`compressAll` 的第三个参数可以传入 `onFileStart`、`onFileDone`、`onProgress` 和 `signal`。

示例见仓库里的 `examples/sdk.mjs`。
