#!/bin/sh
# Install the official Agent Boot binary for the current user.
# Release contract: agent-boot-{darwin,linux}-{amd64,arm64} + checksums.txt.
# Keep all work inside a subshell so piping to sh does not change the caller.
main() (
  set -eu
  fail() { printf 'Agent Boot: %s\n' "$*" >&2; exit 1; }
  command -v curl >/dev/null 2>&1 || fail '需要 curl，请先通过系统包管理器安装。'
  if command -v sha256sum >/dev/null 2>&1; then
    hash_tool=sha256sum
  elif command -v shasum >/dev/null 2>&1; then
    hash_tool=shasum
  elif command -v openssl >/dev/null 2>&1; then
    hash_tool=openssl
  else
    fail '需要 sha256sum、shasum 或 openssl 进行 SHA-256 校验。'
  fi
  case "$(uname -s)" in
    Darwin) os=darwin ;;
    Linux) os=linux ;;
    *) fail '此脚本支持 macOS / Linux。Windows 请使用 install.ps1。' ;;
  esac
  case "$(uname -m)" in
    x86_64|amd64) arch=amd64 ;;
    aarch64|arm64) arch=arm64 ;;
    *) fail '当前架构暂不支持；支持 x64 / ARM64。' ;;
  esac
  if [ "$os" = darwin ] && [ "$(sysctl -in hw.optional.arm64 2>/dev/null || true)" = 1 ]; then
    arch=arm64
  fi
  [ -n "${HOME:-}" ] || fail '无法确定当前用户主目录 HOME。'
  asset="agent-boot-$os-$arch"
  repo=https://github.com/agent-boot/agent-boot
  temp_dir=$(mktemp -d) || fail '无法创建临时目录。'
  staged=
  trap 'rm -rf "$temp_dir"; if [ -n "$staged" ]; then rm -f "$staged"; fi' EXIT
  trap 'exit 130' INT
  trap 'exit 143' TERM
  download() { curl --proto '=https' --tlsv1.2 -fsSL --connect-timeout 15 --max-time 180 --retry 2 "$1" -o "$2"; }

  printf '正在查找 Agent Boot 最新正式版本（%s / %s）…\n' "$os" "$arch"
  download https://api.github.com/repos/agent-boot/agent-boot/releases/latest "$temp_dir/release.json" ||
    fail "无法查询正式版本：可能尚未发布、GitHub API 限流或网络不可达。请查看 $repo/releases"
  tag=$(sed -n 's/.*"tag_name"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' "$temp_dir/release.json")
  case "$tag" in
    ''|*[!A-Za-z0-9._-]*) fail '发布标签格式不受支持，请到 Releases 手动下载。' ;;
  esac
  base="$repo/releases/download/$tag"
  download "$base/$asset" "$temp_dir/$asset" || fail "版本 $tag 没有可下载的 $asset，或 GitHub 网络不可达。请查看 $repo/releases/tag/$tag"
  download "$base/checksums.txt" "$temp_dir/checksums.txt" || fail '缺少 checksums.txt 或下载失败，已停止安装。'
  expected=$(awk -v name="$asset" '{ file=$2; sub(/^\*/, "", file); if (file == name) print tolower($1) }' "$temp_dir/checksums.txt")
  [ "${#expected}" -eq 64 ] || fail '校验文件缺少当前二进制的唯一 SHA-256，已停止安装。'
  case "$expected" in *[!0-9a-f]*) fail 'SHA-256 格式无效，已停止安装。' ;; esac
  case "$hash_tool" in
    sha256sum) actual=$(sha256sum "$temp_dir/$asset" | awk '{ print tolower($1) }') ;;
    shasum) actual=$(shasum -a 256 "$temp_dir/$asset" | awk '{ print tolower($1) }') ;;
    openssl) actual=$(openssl dgst -sha256 "$temp_dir/$asset" | awk '{ print tolower($NF) }') ;;
  esac
  [ "$actual" = "$expected" ] || fail 'SHA-256 校验失败，已停止安装；现有版本未被修改。'
  chmod 755 "$temp_dir/$asset"
  "$temp_dir/$asset" list >/dev/null || fail '发布文件无法在当前系统运行；现有版本未被修改。'

  install_dir="$HOME/.local/bin"
  mkdir -p "$install_dir"
  staged=$(mktemp "$install_dir/.agent-boot.XXXXXX")
  cp "$temp_dir/$asset" "$staged"
  chmod 755 "$staged"
  mv -f "$staged" "$install_dir/agent-boot"
  staged=
  printf '\n已安装 %s 到 %s/agent-boot（SHA-256 已校验）。\n\n' "$tag" "$install_dir"
  if ! "$install_dir/agent-boot" doctor; then
    printf '\n环境检查发现缺失项；可通过 list 查看支持的工具，再按需安装。\n'
  fi
  printf '\n下一步可复制运行：\n  "$HOME/.local/bin/agent-boot" install codex git --dry-run\n'
  printf '\n如需使用简写，可在当前终端执行，并按需加入 shell 配置：\n  export PATH="$HOME/.local/bin:$PATH"\n'
)

main "$@"
