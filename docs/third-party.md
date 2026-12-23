# 第三方依赖

本仓库自身采用 [MITNC-1.0](../LICENSE)。下面这些依赖仍按它们自己的协议分发。版本以当前 `package-lock.json` 为准。

| 依赖 | 版本 | 协议 | 用途 |
| --- | --- | --- | --- |
| `@squoosh-kit/mozjpeg` | 0.2.4 | MIT AND Apache-2.0 | JPEG 编码 |
| `@squoosh-kit/webp` | 0.2.7 | MIT AND Apache-2.0 | WebP 编码 |
| `@squoosh-kit/avif` | 0.2.4 | MIT AND Apache-2.0 | AVIF 编码 |
| `@squoosh-kit/imagequant` | 0.2.4 | MIT AND Apache-2.0 | PNG 调色板量化 |
| `@squoosh-kit/oxipng` | 0.2.4 | MIT AND Apache-2.0 | PNG 无损优化 |
| `pngcrush-wasm` | 1.0.4 | MIT | PNG 无损压缩 |
| `heic-to` | 1.5.2 | LGPL-3.0 | 浏览器内 HEIC 解码 |
| `svgo` | 3.3.5 | MIT | SVG 优化 |
| `vue` | 3.5.42 | MIT | 页面 |
| `element-plus` | 2.14.5 | MIT | 页面组件 |
| `@element-plus/icons-vue` | 2.3.2 | MIT | 页面图标 |
| `jszip` | 3.10.1 | MIT OR GPL-3.0-or-later | 批量下载 ZIP |

`rust-core/Cargo.toml` 里的 crate 协议字段仍是 MIT。对外分发以仓库根目录的 `LICENSE` 为准。
