#!/bin/bash
# 秒开文本 — macOS 一键打包脚本
# 用法：把整个文件夹拷到 Mac 上，双击本文件即可生成 .dmg
# 首次运行会安装 Homebrew / Rust / pake-cli，需联网，约十几分钟

cd "$(dirname "$0")" || exit 1

echo "== 秒开文本 · macOS 打包 =="

# 1) Node.js（pake-cli 需要 22.12+）
if ! command -v node >/dev/null 2>&1 || [ "$(node -v | cut -d. -f1 | tr -d v)" -lt 22 ]; then
  echo "未检测到 Node.js 22+，请先安装：https://nodejs.org/"
  echo "装好后重新双击本脚本。"
  read -r -p "按回车退出…"; exit 1
fi

# 2) Rust（Pake 底层用 Tauri）
if ! command -v cargo >/dev/null 2>&1; then
  echo "安装 Rust…"
  curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y --profile minimal
  export PATH="$HOME/.cargo/bin:$PATH"
fi

# 3) pake-cli
if ! command -v pake >/dev/null 2>&1; then
  echo "安装 pake-cli…"
  npm install -g pake-cli
fi
export PATH="$HOME/.cargo/bin:$PATH"

# 4) 打包（本目录已含 index.html，直接打包当前目录）
echo "开始打包 .dmg（首次编译较慢）…"
pake . --name 秒开文本 --use-local-file --targets dmg --json > pake-mac-result.json 2> pake-mac-build.log
code=$?

if [ $code -eq 0 ]; then
  echo "完成！安装包在本目录，或见 pake-mac-result.json 中的路径。"
else
  echo "打包失败（退出码 $code），详见 pake-mac-build.log"
fi

open . 2>/dev/null || true
read -r -p "按回车退出…"
