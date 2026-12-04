# Agent Boot 网站

面向新机器的中文入门指引：选择 Windows、macOS 或 Linux，复制命令，在本机下载 Agent Boot、检查环境，再按需安装工具。

- 网站：https://agent-boot.github.io/
- CLI：https://github.com/agent-boot/agent-boot
- 发布包：https://github.com/agent-boot/agent-boot/releases

## 本地查看

纯静态 HTML / CSS / JavaScript，没有构建步骤，也不依赖前端框架、CDN、外部字体或 npm 包。

```sh
python3 -m http.server 8080
```

打开 http://localhost:8080/ 。站点命令始终指向正式域名，不受本地预览地址影响。

## 使用流程

1. 自动识别桌面操作系统，也可手动切换；手机用户需要选择目标电脑系统。
2. 复制引导命令。脚本识别 CPU 架构，从最新正式 Release 下载 CLI，验证 SHA-256，检查二进制能否运行，再安装到当前用户目录并执行 `doctor`。
3. 选择 Codex / Git，默认使用 `--dry-run` 预览安装计划，关闭开关后生成实际安装命令。
4. 可以复制 `list`、`doctor` 命令检查支持情况和安装结果。

Windows 使用 PowerShell 5.1 / 7；macOS / Linux 使用 POSIX sh。引导脚本不安装开发工具，不改变系统级 PATH，也不需要 Git、Node.js、Go、Python 或 jq。工具安装由 CLI 处理。Unix 需要 curl 和 sha256sum / shasum / openssl 之一；Windows 使用系统 PowerShell 的 SHA-256 功能。

Unix 安装位置为 `~/.local/bin/agent-boot`，网页后续命令使用完整路径，无需重开终端。Windows 安装位置为 `%LOCALAPPDATA%\Programs\AgentBoot\agent-boot.exe`，安装目录加入用户 PATH 与当前 PowerShell 的 PATH。

首次引导需要终端可访问 GitHub API 和 GitHub Releases，可沿用终端已有代理。GitHub API 限流、尚无正式版本、缺少目标平台文件、校验失败时，脚本会报错停止。校验通过且 `list` 可运行前，不覆盖已有安装。

## 与 CLI Release 的文件约定

CLI 已发布 [v0.1.0](https://github.com/agent-boot/agent-boot/releases/tag/v0.1.0)，包含六个平台的二进制和 `SHA256SUMS`。页面查询最新正式 Release 并检查对应平台文件与校验清单；没有正式版本时显示“首个正式版本准备中”。Linux 首版仅支持 Ubuntu / Debian。

CLI 仓库发布时，上传下列单文件二进制和 `SHA256SUMS`。命名以 CLI 的实际构建脚本与 Release 为准，改名需同步引导脚本、网页检测和测试。

| 系统 | 架构 | Release 文件名 |
| --- | --- | --- |
| Windows | x64 | `agent-boot-windows-amd64.exe` |
| Windows | ARM64 | `agent-boot-windows-arm64.exe` |
| macOS | Intel | `agent-boot-darwin-amd64` |
| macOS | Apple Silicon | `agent-boot-darwin-arm64` |
| Linux | x64 | `agent-boot-linux-amd64` |
| Linux | ARM64 | `agent-boot-linux-arm64` |

发布标签仅支持字母、数字、点、下划线和连字符，如 `v0.1.0`。必须是正式 Release；draft / prerelease 不参与 latest 下载。二进制直接上传，不使用 zip 或 tar.gz，Linux 使用 `CGO_ENABLED=0` 构建。`SHA256SUMS` 使用标准 sha256sum 格式，每个文件恰好一条记录：

```text
<64 位 SHA-256 十六进制值>  agent-boot-linux-amd64
```

所有文件必须在同一个 Release 中。脚本先查询固定版本标签，然后从该标签下载二进制与校验文件，避免更新 latest 时混用版本。不通过第三方代理分发，不关闭 TLS 校验，不执行未经 SHA-256 校验的二进制。

页面只根据 Release 文件判断某个系统是否有包；实际架构由本机脚本识别。校验成功表明文件和同一 Release 的校验清单一致，不等同于独立的代码签名或发布者身份验证。

## 部署到 GitHub Pages

站点内容位于 `main` 根目录，附带 `.nojekyll`。在仓库 **Settings → Pages → Build and deployment** 选择 **Deploy from a branch → main → / (root)**，保存即可。无需添加 Actions 工作流。仓库名为组织主页仓库 `agent-boot.github.io`，域名为 https://agent-boot.github.io/ 。

首次部署可能需要几分钟。检查根页面、`assets/app.js`、`install.sh` 和 `install.ps1` 都能访问后，再对外分享。站点可以在 CLI 发布前上线，但安装功能需满足上面的 Release 文件约定。

## 验证

```sh
node --test tests/*.test.mjs
python3 -m unittest discover -s tests -p 'test_*.py' -v
sh -n install.sh
```

Node 测试覆盖系统识别、命令生成、发布文件判断。Python 测试使用本地模拟的网络响应与二进制，验证 Unix 两种操作系统、两种架构、Rosetta、安装路径含空格、缺少发布、校验失败、无匹配清单、不可运行文件和旧版本保留。它不会联网或安装真实开发工具。

2026-12-04 已用 `v0.1.0` 的真实 Linux amd64 发布包完成下载、`SHA256SUMS` 校验、临时用户目录（路径含空格）安装和 `doctor` 检查，安装脚本返回 0，安装后的 `--version` 显示 `agent-boot 0.1.0`。另外验证了 `list --lang zh`、`list --lang en` 和 `install codex git --dry-run --mirror npmmirror --lang zh`；预览未向隔离的 HOME 写入内容。没有在此次验证中实际安装 Codex、Git 等开发工具。

PowerShell 脚本需要在真实 Windows / Windows PowerShell 5.1 与 PowerShell 7 上做下载、用户 PATH 和可执行文件验证；Linux 上的测试不代表已经完成 Windows 实机验证。浏览器核对三系统切换、工具选择、预览开关、复制成功与权限拒绝回退、移动端布局与键盘导航。
