# 轻压（image-compressor）

浏览器本地图片压缩工具。标准模式对 JPEG、WebP、PNG 使用已测过的智能压缩；自定义模式仍走界面上的质量和编码器参数。AVIF 智能压缩、分步缩放、压缩建议默认关闭。

## 本地运行

```bash
npm install
npm run dev
```

打开终端里的地址（一般是 `http://localhost:5173/`）。

```bash
npm run build    # 产出 dist/
npm run preview  # 预览构建结果
```

## 智能压缩开关

见 `src/qingya-features.js`：

| 开关 | 默认 | 作用 |
| --- | --- | --- |
| `jpegOptimizer` | 开 | 标准模式：MozJPEG 基线质量 85，再试预测质量 |
| `webpOptimizer` | 开 | 标准模式：WebP 基线质量 85，再试预测质量 |
| `pngOptimizer` | 开 | 标准模式：按特征搜调色板 |
| `avifOptimizer` | 关 | 测过收益很小、耗时长 |
| `imageResizer` | 关 | 分步缩放相对一次缩放无画质收益 |
| `compressionAdvisor` | 关 | 只读建议，界面不显示 |

自定义勾选后不走上述三条搜索。

## Rust 核心

`rust-core/` 提供分析、画质比较和压缩计划。浏览器 WASM 在 `public/qingya-core/`。

```bash
npm run core:test
npm run core:build
```

需要 Rust、`wasm32-unknown-unknown`、`wasm-bindgen`。

## 测试

```bash
node --test tests/*.test.mjs
npm run core:test
```

## 验收文档

阶段报告和基准结果在 `docs/`：`phase-2.1`、`phase-3a`、`phase-3a.1`、`phase-3b`。
