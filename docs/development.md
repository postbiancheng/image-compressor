# 开发

## 目录

```text
src/main.js          页面入口
src/app/             界面、下载和展示
src/compress/        压缩方案、画质门槛和各格式搜索
src/runtime/         解码、Worker 和 WASM 资源路径
src/sdk/             给页面和其他项目调用的压缩接口
sdk/                 npm 包清单、资源复制脚本和第三方说明
public/codecs/       从 node_modules 同步的编码器
public/halo-compress-core/  已提交的浏览器 WASM
rust-core/           分析、画质比较和压缩计划
scripts/             构建和同步脚本
examples/            SDK 调用示例
tests/               单元测试和端到端测试
docs/                当前文档；早期报告在 docs/archive/
```

页面和 SDK 都调用 `src/sdk/create-compressor.mjs`。真正的单文件流程在 `src/compress/compress-file.mjs`。

## 常用命令

```bash
npm install
npm run dev
npm test
npm run core:test
npm run build
npm run build:sdk
npm run pack:sdk
npm run test:e2e
```

`npm run build:sdk` 会把 `docs/sdk.md` 复制为 `dist-sdk/README.md`，并把 `examples/sdk-host.html` 复制为 `dist-sdk/example.html`。`dist-sdk/` 同时是 npm 包目录，清单来自 `sdk/npm-package.json`，版本跟根目录 `package.json` 一致。`npm run pack:sdk` 只打出安装包。根目录 `package.json` 保持 `"private": true`。

`npm test` 运行 `tests/*.test.mjs`。`npm run test:e2e` 先执行 `npm run build`，再用 Playwright 打开 `vite preview`。样图在 `tests/e2e/fixtures/`，可用 `npm run fixtures:e2e` 重新生成。智能压缩样图的输出字节和 `tests/e2e/standard-sha256.json` 比对。

编码器静态文件由 `npm run codecs:sync` 从 `node_modules` 复制到 `public/codecs/`。

## Rust 核心

`rust-core/` 提供分析、画质比较和压缩计划。浏览器 WASM 在 `public/halo-compress-core/`，并且提交在仓库里。工具链固定为 Rust 1.83.0（`rust-toolchain.toml`）和 wasm-bindgen-cli 0.2.129。

```bash
npm run core:test
npm run core:build
```

改了 Rust 核心后重编 WASM，并把 `public/halo-compress-core/` 一起提交。CI 在 Linux 上核对这份产物。macOS 本机重编的字节和 CI 不一致，所以有 Docker 时用 `sh scripts/core-build-linux.sh`，否则用 `npm run core:build`。

`npm install` 会通过 `prepare` 设置 `git config core.hooksPath .githooks`。没有 `.git` 时，这一步直接跳过。

暂存区改到 `rust-core/src/`、`rust-core/Cargo.toml`、`rust-core/Cargo.lock`、`rust-toolchain.toml` 或任意 `Cargo.toml` / `Cargo.lock` 时，`.githooks/pre-commit` 会重编 WASM。有 Docker 时按 Linux amd64 重编，否则运行 `npm run core:build`。重编结果和暂存内容不一致就拒绝提交。没装好对应工具链时，钩子会打印安装方式并拒绝提交。跳过一次检查可以用 `git commit --no-verify`，或 `HALO_COMPRESS_SKIP_WASM_CHECK=1 git commit`。

指标说明见 [rust-core/README.md](../rust-core/README.md)。

## CI

`.github/workflows/ci.yml` 在推送到 `main` 和拉取请求时运行：Rust 测试、重编并核对 `public/halo-compress-core/`、`npm test`、生产构建、SDK 构建，以及 Chromium 端到端测试。

`.github/workflows/publish.yml` 在推送 `v*` 标签时运行同样的检查，然后发布 `@postbiancheng/halo-compress`。标签去掉 `v` 之后必须等于 `package.json` 的版本。发布使用 npm 可信发布，不使用长期令牌。
