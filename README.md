# Halo图压（Halo Compress）

本地图片压缩，不上传到服务器。当前是网页版，之后会再做客户端。默认使用智能压缩：在画质门槛内继续缩小 JPEG、WebP 和 PNG。另外提供五级压缩档位和自定义参数。

本仓库采用 [MIT + NO CLAUDE License (MITNC-1.0)](LICENSE)。第三方编码器和依赖仍按其各自协议分发，见 [docs/third-party.md](docs/third-party.md)。

## 能做什么

- 拖入图片或文件夹，批量压缩后单张下载，或多张打包成 ZIP。
- 压缩方案：智能压缩、档位 1 到 5、自定义。
- 输出格式：原格式、JPG、PNG、WebP、AVIF。SVG 只优化 SVG。
- 可改输出尺寸、裁剪，以及自定义模式下的编码器参数。
- 同一套压缩能力封装成浏览器 SDK，页面本身也走这套 SDK。

支持 JPG、PNG、WebP、GIF、SVG、AVIF、HEIC / HEIF。GIF、HEIC / HEIF 在“原格式”下输出 JPG。多帧 GIF 只保留第一帧，也可以改留原 GIF。浏览器解不了 HEIC 时，请改用 Safari，或先导出为 JPG。

压缩结果如果不比原文件小，并且容器格式没变，就保留原文件。更高一档如果反而更大，会改用更低一档里更小的结果。

模式和档位的具体规则见 [docs/compression.md](docs/compression.md)。

## 本地运行

```bash
npm install
npm run dev
```

打开终端里的地址，一般是 `http://localhost:5173/`。

```bash
npm run build      # 产出 dist/
npm run preview    # 预览构建结果
npm run build:sdk  # 产出 dist-sdk/
```

## Docker

镜像在构建阶段用 Node 打包前端，运行阶段由 nginx 提供 `dist/`。不需要 Rust。宿主端口默认 `8080`，可用 `HOST_PORT` 修改。

```bash
docker compose up -d --build
```

浏览器打开 `http://localhost:8080/`。

## 给其他项目用

```bash
npm run codecs:sync
npm run build:sdk
```

把整个 `dist-sdk/` 放到宿主项目能访问的静态目录，例如 `/vendor/halo-compress/`。目录里需要同时有 `halo-compress.mjs`、`codecs/`、`halo-compress-core/` 和 `heic-to.js`。Worker、WASM 和 HEIC 解码器都按这个目录解析，宿主页面和这些文件需要同源。打包结果里的 `README.md` 和 `example.html` 就是接入说明和可运行示例。

```js
import { createCompressor } from '/vendor/halo-compress/halo-compress.mjs'

const compressor = createCompressor({
  assetBase: '/vendor/halo-compress/',
})

const result = await compressor.compress(file, {
  mode: 'smart',      // smart | level | custom
  level: 3,           // 档位模式用 1 到 5
  format: 'original', // original | jpg | png | webp | avif | svg
})

// result.blob, result.name, result.size, result.keptOriginal, result.notice
compressor.dispose()
```

也可以一次压多张：`await compressor.compressAll(files, { mode: 'level', level: 4 })`。参数、返回值、取消和尺寸选项见 [docs/sdk.md](docs/sdk.md)。

也可以按 npm 包接入。包名是 `@postbiancheng/halo-compress`。安装后运行 `npx halo-compress-copy-assets public/halo-compress`，再 `import { createCompressor } from '@postbiancheng/halo-compress'`，并传入 `assetBase: '/halo-compress/'`。根目录保持私有，发布的是 `dist-sdk/`。

## 测试

```bash
npm test
npm run core:test
npm run test:e2e
```

GitHub Actions 会跑 Rust 测试、JavaScript 测试、生产构建、SDK 构建和端到端测试，并核对提交的 `public/halo-compress-core/`。

## 文档

| 文档 | 内容 |
| --- | --- |
| [docs/compression.md](docs/compression.md) | 智能压缩、五级档位、自定义模式 |
| [docs/sdk.md](docs/sdk.md) | 浏览器 SDK 的接入方式和返回值 |
| [docs/development.md](docs/development.md) | 目录、构建、测试和 Rust 核心 |
| [CHANGELOG.md](CHANGELOG.md) | 版本记录 |
| [docs/archive/](docs/archive/) | 早期阶段报告 |

## 协议

见根目录 [`LICENSE`](LICENSE)。
