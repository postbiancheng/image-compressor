# 更新记录

## 1.1.2 — 2026-12-23

- 推送版本标签后，由 GitHub Actions 通过 npm 可信发布 `@postbiancheng/halo-compress`。

## 1.1.1 — 2026-12-23

- npm 包保留 `halo-compress-copy-assets` 命令。复制脚本改为 `copy-assets.js`，避免发布时被丢掉。

## 1.1.0 — 2026-12-23

- 产品名称改为 Halo图压，英文名 Halo Compress。SDK 和内部资源名改为 `halo-compress`。
- 产品简介改为本地图片压缩。当前版本是网页版。
- SDK 可以按静态目录或 npm 包接入。npm 包名是 `@postbiancheng/halo-compress`。
- 提交 WASM 时，有 Docker 的机器按 CI 使用的 Linux 环境重编，避免 macOS 产物和 CI 对不上。

## 1.0.0 — 2026-12-23

首个准备发布的版本。

- 浏览器本地压缩 JPG、PNG、WebP、GIF、SVG、AVIF、HEIC / HEIF。
- 压缩方案分为智能压缩、五级档位和自定义。默认智能压缩，档位默认 3。
- 智能压缩对 JPEG、WebP、PNG 搜索更小且仍过画质门槛的结果。AVIF 智能搜索、分步缩放和压缩建议保持关闭。
- 档位 PNG 在各自色数范围内搜索；2 档和 3 档会丢掉把近乎看不见的深色细线压成彩色轮廓的调色板。
- 更高一档如果结果更大，回退到更低一档里更小的结果。结果不比原文件小且格式未变时，保留原文件。
- 多帧 GIF 提示只保留了第一帧，并可以改留原 GIF。
- 压缩能力封装为浏览器 SDK，页面与宿主项目共用 `createCompressor`。
- PNG 量化和图像分析在 Worker 中执行，支持取消和超时。
