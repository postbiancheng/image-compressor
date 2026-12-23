# 轻压（image-compressor）

浏览器本地图片压缩工具。默认智能压缩会对 JPEG、WebP、PNG 搜索更小但仍过画质门槛的结果；另外提供五级压缩档位和自定义参数。AVIF 智能压缩、分步缩放、压缩建议默认关闭。

本仓库采用 [MIT + NO CLAUDE License (MITNC-1.0)](LICENSE)。

## 本地运行

```bash
npm install
npm run dev
```

打开终端里的地址（一般是 `http://localhost:5173/`）。

```bash
npm run build    # 产出 dist/
npm run preview  # 预览构建结果
npm run build:sdk  # 产出 dist-sdk/，给其他项目调用
```

## 给其他项目用

核心压缩能力封装在浏览器 SDK 里。页面本身也走同一套 `createCompressor`。

```bash
npm run codecs:sync
npm run build:sdk
```

把整个 `dist-sdk/` 放到宿主项目能访问的静态目录，例如 `/vendor/qingya/`。这个目录里必须同时有 `qingya.mjs`、`codecs/`、`qingya-core/` 和 `heic-to.js`。Worker、WASM 和 HEIC 解码器都按这个目录解析，宿主页面和这些文件需要同源。

```js
import { createCompressor } from '/vendor/qingya/qingya.mjs'

const compressor = createCompressor({
  assetBase: '/vendor/qingya/',
})

const result = await compressor.compress(file, {
  mode: 'smart',      // smart | level | custom
  level: 3,           // 档位模式用 1 到 5
  format: 'original', // original | jpg | png | webp | avif | svg
})

// result.blob, result.name, result.size, result.keptOriginal, result.notice
compressor.dispose()
```

也可以一次压多张：`await compressor.compressAll(files, { mode: 'level', level: 4 })`。自定义模式再传入 `quality`、`pngColors`、`jpeg`、`webp`、`avif` 等参数。取消用 `signal`，进度用 `onProgress(label, fraction)`。

本仓库源码也可以直接引用 `src/sdk/index.mjs`。这时默认从当前页面目录找 `codecs/` 和 `qingya-core/`。第三方编码器和依赖仍按其各自协议分发。

## Docker

镜像在构建阶段用 Node 打包前端，运行阶段由 nginx 提供 `dist/`。不需要 Rust。宿主端口默认 `8080`，可用 `HOST_PORT` 修改。

```bash
docker compose up -d --build
```

浏览器打开 `http://localhost:8080/`。编码器 WASM 在 `public/codecs/`，由 `npm run codecs:sync` 从 `node_modules` 复制。

## 智能压缩开关

见 `src/qingya-features.mjs`：

| 开关 | 默认 | 作用 |
| --- | --- | --- |
| `jpegOptimizer` | 开 | 智能压缩：MozJPEG 基线质量 85，再试预测质量；预测通过后再向下探一档 |
| `webpOptimizer` | 开 | 智能压缩：WebP 基线质量 85、method 5，再试预测质量 |
| `pngOptimizer` | 开 | 智能压缩：按特征搜调色板；照片类 PNG 会再试高色彩调色板。结果仍接近原图大小时，再试 192 色和 128 色，只接受过严格门槛、至少再小 8%，并且没有把深色底上的浅色笔画压断的结果 |
| `avifOptimizer` | 关 | 测过收益很小、耗时长 |
| `imageResizer` | 关 | 分步缩放相对一次缩放无画质收益 |
| `compressionAdvisor` | 关 | 只读建议，界面不显示 |

档位 1 到 5 使用固定的 JPEG 和 WebP 质量。1 档 PNG 只做无损压缩；2 到 5 档 PNG 在各自色数上限内搜索，并保留更小且过画质门槛的结果。2 档和 3 档如果会把几乎看不见的深色细线压成彼此分开的彩色轮廓，就丢掉这个调色板结果。浅色柔边，以及一整块跟着邻近颜色走的阴影，不会因此被丢掉。3 到 5 档还会试 8 色和 4 色，但只接受色块平整、色彩变化少、结构相似度仍高的图。如果更高一档反而更大，就改用更低一档里更小的结果。自定义模式仍按界面上的质量、颜色和编码器，不走上述搜索。

## Rust 核心

`rust-core/` 提供分析、画质比较和压缩计划。浏览器 WASM 在 `public/qingya-core/`，并且提交在仓库里。工具链固定为 Rust 1.83.0（`rust-toolchain.toml`）和 wasm-bindgen-cli 0.2.129。

```bash
npm run core:test
npm run core:build
```

改了 Rust 核心后运行 `npm run core:build`，并把 `public/qingya-core/` 一起提交。

`npm install` 会通过 `prepare` 执行 `git config core.hooksPath .githooks`。没有 `.git` 时（包括 Docker 构建里只复制了 `package.json` 的 `npm ci`）这一步直接跳过。

暂存区改到 `rust-core/`、`rust-toolchain.toml` 或任意 `Cargo.toml` / `Cargo.lock` 时，`.githooks/pre-commit` 会运行 `npm run core:build`。重编结果和暂存内容不一致就拒绝提交，需要再执行 `git add public/qingya-core`。没改这些路径时钩子不做任何事。

没装好 Rust 1.83.0、`wasm32-unknown-unknown` 或 wasm-bindgen-cli 0.2.129 时，钩子会打印安装方式并拒绝提交。跳过一次检查可以用 `git commit --no-verify`，或 `QINGYA_SKIP_WASM_CHECK=1 git commit`。

## CI

这个仓库目前没有接上会执行工作流的 CI 服务。`.github/workflows/ci.yml` 仍然留着：Origin 没有自己的工作流格式，Depot 和 Buildkite 会跑仓库里的 GitHub Actions。接上之后它会跑 `npm run core:test`、`node --test tests/*.test.mjs`、`npm run build`、`npm run test:e2e`，并核对 `public/qingya-core/`。在那之前，本地 pre-commit 钩子负责拦住过期的 WASM。

## 测试

```bash
node --test tests/*.test.mjs
npm run core:test
npm run test:e2e
```

`npm run test:e2e` 先执行 `npm run build`，再用 Playwright 以 Chromium headless 打开 `vite preview` 的生产构建。样图在 `tests/e2e/fixtures/`，用 `npm run fixtures:e2e` 确定性重新生成。智能压缩样图的输出字节和 `tests/e2e/standard-sha256.json` 比对。

单帧 GIF 仍按第一帧输出 JPG。多帧样图 `motion.gif` 会提示「动图只保留了第一帧」，并可以改留原 GIF；输出不是动画 WebP。仓库里的 WebP 编码器只有静图接口，没有再加一套动画编码器。没有附带可解码的 HEIC 样张。端到端测试用一份非法的 `.heic` 检查失败提示：浏览器解不了时，说明请改用 Safari，或先在相册里导出 JPG。Safari 若能自己解码，会直接用浏览器的位图，不再走页面里的 HEIC 解码器。

PNG 的调色板量化（ImageQuant）、无损优化（OxiPNG），以及 qingya-core 的分析、对比和编码策略，在 Worker 里执行。压缩过程中每一行有「取消」，底部有「全部取消」。单次编码或分析超时会终止对应 Worker，并在该行显示错误；下一次调用会再启动一个 Worker。

## 验收文档

阶段报告和基准结果在 `docs/`：`phase-2.1`、`phase-3a`、`phase-3a.1`、`phase-3b`。

## 协议

见根目录 [`LICENSE`](LICENSE)。第三方编码器和依赖仍按其各自协议分发。
