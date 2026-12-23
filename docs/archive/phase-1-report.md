# Phase 1 测试报告

日期：2026-10-16。只完成图片分析，没有改压缩结果。

## 现有流水线

前端是 `src/main.js` 里的 Vue 3 应用，不是独立 TypeScript 工程。标准模式的行为保持原样：

- JPEG：嵌入的 MozJPEG，质量 85，渐进式、优化霍夫曼表、Trellis。自定义模式才改这些开关。
- PNG：ImageQuant + OxiPNG，依次试 64、16、4 色，抽样约 8000 像素，RGB 平均绝对误差不超过 2 才保留，否则 256 色。自定义调色板走同一编码器；无损走 PNGCrush，默认 `-m 6`，极限 `-brute`。
- WebP：libwebp，标准模式质量 85。自定义模式才使用 method、Sharp YUV、无损。
- AVIF：现有编码器，界面默认质量 50、速度 6。
- SVG：SVGO multipass。GIF 和 HEIC/HEIF 先解码再按 JPEG 编码。
- 尺寸和格式都没变，且结果不小于原文件时，返回原文件。

实际调用的是 `public/embedded-codecs.js` 里的 `encode(pixels, width, height, options)`，跑在现有编码 Worker。npm 包 `@squoosh-kit/*` 0.2.4 / webp 0.2.7 是同源编码器，许可证 MIT AND Apache-2.0。pngcrush-wasm 1.0.4 是 MIT。heic-to 1.5.2 是 LGPL-3.0。SVGO 3.3.2 是 MIT。

## 本次交付

- `rust-core/`：抽样 RGBA 分析，7 个 Rust 测试通过。
- `public/halo-compress-core/halo_compress_core_bg.wasm`：43 KB。配套 JS 约 12 KB。
- `src/halo-compress-features.js`：五个开关默认 `false`。
- 现有编码 Worker 增加 `kind: 'analyze'`。开关关闭时压缩不会发这个消息。
- 分析失败只记录回退，不改变编码。

## 基准

机器是本机 Apple Silicon，Node 26。每组先预热一次，再取 5 次平均。图片是合成的 RGBA，不是 200 张真实图库。

| 运行时 | 1920×1080 平坦 | 条纹 | 噪声 | 2436×1119 平坦 |
| --- | ---: | ---: | ---: | ---: |
| 现有抽样色差循环 | 0.062 ms | 0.046 ms | 0.037 ms | 0.013 ms |
| Rust 本机 | 1.771 ms | 0.191 ms | 0.133 ms | 0.120 ms |
| WASM（含拷进线性内存） | 0.484 ms | 0.316 ms | 0.300 ms | 0.330 ms |

现有循环只对大约 8000 个像素做三通道绝对差，不做颜色、边缘和透明度统计，所以更快是预期结果。WASM 稳定在 0.3–0.5 ms，相对整次 JPEG/PNG 编码可以忽略，但也没有证明能缩短压缩总时间。第一组本机 1.771 ms 明显高于后面几组，当作冷启动，不拿来当稳态。

浏览器进程峰值内存没有可靠采集接口，这里不填数字。Node 的 `heapUsed` 大约 4.4–5.2 MB，包含测试脚本本身，不能当成图片处理峰值。

合成噪声被标成 `SCREENSHOT`。分类只是启发式，不能拿来决定压缩质量。48×48 带透明边的色块会被标成 `ICON`。

## 结论

1. 分析模块能在 WASM 里跑通，单张 1080p 大约 0.3–0.5 ms。它没有让现有压缩变快。
2. 还没有 PNG、缩放、参数推荐的收益数据。
3. PNG 体积没有变化，因为优化器没接入，开关也是关的。
4. JPEG、WebP、AVIF 没有变化。
5. 压缩耗时没有下降。
6. 峰值内存没有可比较的浏览器数据。
7. 新增加载体积约 43 KB WASM + 12 KB JS。开关关闭时页面不会请求它。
8. 不建议默认打开图片分析。
9. 图片分析保持实验状态，等它真正参与选候选并证明体积或速度有收益后再开。
