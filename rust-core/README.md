# qingya-core

轻压的浏览器端图片分析核心。Phase 1 只包含 `image-analyzer`。编码仍由现有 MozJPEG、ImageQuant、OxiPNG、libwebp、AVIF 和 PNGCrush 完成。

分析开关默认关闭。打开 `src/qingya-features.js` 里的 `imageAnalyzer` 后，现有编码 Worker 会在压缩前多做一次分析；WASM 加载或分析失败时，压缩继续走原来的编码器。

## 构建

需要 Rust 1.83.0（见仓库根目录的 `rust-toolchain.toml`）、`wasm32-unknown-unknown`，以及 wasm-bindgen-cli 0.2.129。`npm run core:build` 会检查 CLI 版本，并用固定路径重映射生成 `public/qingya-core/`。

```bash
npm run core:test
npm run core:build
npm run core:bench
```

`npm run core:build` 把浏览器包写到 `public/qingya-core/`。`npm install` 启用的 pre-commit 钩子会在暂存区包含 Rust 输入时重编并要求把 `public/qingya-core/` 一并暂存。Node 基准包在 `rust-core/pkg-node/`，由 `scripts/bench-analyzer.mjs` 使用。

当前浏览器包体积：`qingya_core_bg.wasm` 约 43 KB（未再跑 wasm-opt）。

## 指标

输入是紧凑的 RGBA8，长度必须等于 `width * height * 4`。默认最多抽样 12 000 个像素，步长为 `max(1, 像素数 / 12000)`。不复制输入缓冲区。邻域比较读取原图像素。

| 字段 | 范围 | 含义 |
| --- | --- | --- |
| colorCountEstimate | 整数 | 样本中不同的 8-bit RGB 个数。整图小于等于 12 000 像素时是精确值，否则只是样本下界 |
| colorEntropy | 0–1 | 5 bit/通道 RGB 直方图的香农熵，除以 15 |
| edgeDensity | 0–1 | 相邻像素亮度差 ≥ 28 的比例。亮度 `Y = (54R + 183G + 19B) / 256` |
| textureComplexity | 0–1 | 相邻亮度差的平均值 / 255 |
| gradientScore | 0–1 | 水平间隔 8 像素的亮度差落在 6–36 的比例 |
| transparentRatio | 0–1 | alpha 为 0 的样本比例 |
| semiTransparentRatio | 0–1 | alpha 在 1–254 的样本比例 |

`PHOTO`、`ILLUSTRATION`、`SCREENSHOT`、`ICON` 的分数都在 0–1。最高分低于 0.45 时返回 `UNKNOWN`。最高分与第二名相差小于 0.08 时返回 `MIXED`。分类结果不直接决定压缩质量。
