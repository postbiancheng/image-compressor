#!/bin/sh
# Rebuild public/halo-compress-core with the same Linux amd64 toolchain CI uses.
# macOS builds of this crate are not byte-identical to the Linux artifact.
set -eu

root=$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)
image=rust:1.83.0-bookworm
mirror=docker.m.daocloud.io/library/rust:1.83.0-bookworm
cache_rustup="$root/.cache/rustup-linux"
cache_bindgen="$root/.cache/wasm-bindgen"
bindgen_tgz="$cache_bindgen/wasm-bindgen-0.2.129-x86_64-unknown-linux-musl.tar.gz"
bindgen_url=https://github.com/rustwasm/wasm-bindgen/releases/download/0.2.129/wasm-bindgen-0.2.129-x86_64-unknown-linux-musl.tar.gz
bindgen_sha=82d12bb940e2d4e72e0d5605387fc1b8ca179044e012b620f0ce4e7440e8320e

if ! command -v docker >/dev/null 2>&1; then
  echo "需要 Docker，才能按 CI 的 Linux 环境重编 public/halo-compress-core/。" >&2
  exit 1
fi

if ! docker image inspect "$image" >/dev/null 2>&1; then
  if docker image inspect "$mirror" >/dev/null 2>&1; then
    image=$mirror
  else
    docker pull --platform linux/amd64 "$image"
  fi
fi

mkdir -p "$cache_rustup" "$cache_bindgen"
if [ ! -f "$bindgen_tgz" ]; then
  curl -fsSL --retry 5 --retry-delay 2 -o "$bindgen_tgz" "$bindgen_url"
fi
echo "$bindgen_sha  $bindgen_tgz" | shasum -a 256 -c -

registry_mount=""
if [ -d "${CARGO_HOME:-$HOME/.cargo}/registry" ]; then
  registry_mount="-v ${CARGO_HOME:-$HOME/.cargo}/registry:/usr/local/cargo/registry"
fi

# The official image keeps the default toolchain in /usr/local/rustup.
# Seed the cache once so later rebuilds do not download rust-std again.
if [ ! -f "$cache_rustup/settings.toml" ]; then
  docker run --rm --platform linux/amd64 \
    -v "$cache_rustup:/out" \
    "$image" \
    bash -c 'cp -a /usr/local/rustup/. /out/'
fi

# shellcheck disable=SC2086
docker run --rm --platform linux/amd64 \
  -v "$root:/src" -w /src \
  -v "$cache_rustup:/usr/local/rustup" \
  -v "$cache_bindgen:/opt/wasm-bindgen" \
  $registry_mount \
  -e PATH="/usr/local/cargo/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin" \
  -e RUSTUP_HOME=/usr/local/rustup \
  -e CARGO_HOME=/usr/local/cargo \
  "$image" \
  bash -c '
    set -euo pipefail
    for attempt in 1 2 3 4 5; do
      if rustup target add wasm32-unknown-unknown; then
        break
      fi
      if [ "$attempt" -eq 5 ]; then
        echo "安装 wasm32-unknown-unknown 失败。" >&2
        exit 1
      fi
      sleep $((attempt * 3))
    done
    tar -xzf /opt/wasm-bindgen/wasm-bindgen-0.2.129-x86_64-unknown-linux-musl.tar.gz -C /tmp
    install -m 755 /tmp/wasm-bindgen-0.2.129-x86_64-unknown-linux-musl/wasm-bindgen /usr/local/cargo/bin/wasm-bindgen
    export RUSTFLAGS="--remap-path-prefix /src=/halo-compress"
    cargo build --release --locked --offline --target wasm32-unknown-unknown --manifest-path rust-core/Cargo.toml
    wasm-bindgen --target web --out-dir public/halo-compress-core rust-core/target/wasm32-unknown-unknown/release/halo_compress_core.wasm
  '

if [ "$(id -u)" -ne 0 ]; then
  chown -R "$(id -u):$(id -g)" "$root/public/halo-compress-core" "$root/rust-core/target" "$cache_rustup" 2>/dev/null || true
fi
