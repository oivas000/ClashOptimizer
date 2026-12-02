#!/usr/bin/env bash
set -euo pipefail

export PATH="$HOME/.cargo/bin:$HOME/.bun/bin:$PATH"

MSG="${1:-Update ClashOptimizer}"
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

echo "==> 1. Testing Rust engine & building WASM..."
cd "$ROOT_DIR/rust-engine"
cargo test
wasm-pack build --target web --out-dir ../web/src/wasm

echo "==> 2. Installing dependencies, type-checking & building web app..."
cd "$ROOT_DIR/web"
bun install
bunx tsc --noEmit
bun run build

echo "==> 3. Pushing to GitHub (triggers GitHub Pages deployment)..."
cd "$ROOT_DIR"
git add -A
if git diff --cached --quiet; then
  echo "No changes to commit."
else
  git commit -m "$MSG"
fi
git push -u origin main

echo "==> Done! GitHub Actions will deploy to https://clashoptimizer.oivas000.tech"
