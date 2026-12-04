# Install the official Agent Boot binary for the current Windows user.
# Compatible with Windows PowerShell 5.1 and PowerShell 7.
# Release contract: agent-boot-windows-{amd64,arm64}.exe + checksums.txt.
function Install-AgentBoot {
    [CmdletBinding()]
    param()
    $ErrorActionPreference = 'Stop'
    if ($env:OS -ne 'Windows_NT') { throw '此脚本用于 Windows。macOS / Linux 请使用 install.sh。' }
    if (-not $env:LOCALAPPDATA) { throw '无法确定当前用户目录 LOCALAPPDATA。' }
    [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
    # PROCESSOR_ARCHITEW6432 preserves native architecture in a 32-bit shell.
    $nativeArch = if ($env:PROCESSOR_ARCHITEW6432) { $env:PROCESSOR_ARCHITEW6432 } else { $env:PROCESSOR_ARCHITECTURE }
    switch ($nativeArch.ToUpperInvariant()) {
        'AMD64' { $arch = 'amd64' }
        'ARM64' { $arch = 'arm64' }
        default { throw "不支持的系统架构：$nativeArch。支持 x64 / ARM64。" }
    }
    $repo = 'https://github.com/agent-boot/agent-boot'
    $asset = "agent-boot-windows-$arch.exe"
    $tempDir = Join-Path ([IO.Path]::GetTempPath()) ([IO.Path]::GetRandomFileName())
    $staged = $null
    New-Item -ItemType Directory -Path $tempDir | Out-Null
    try {
        Write-Host "正在查找 Agent Boot 最新正式版本（Windows / $arch）…"
        try {
            $release = Invoke-RestMethod -Uri 'https://api.github.com/repos/agent-boot/agent-boot/releases/latest' -Headers @{ Accept = 'application/vnd.github+json' } -TimeoutSec 30
        } catch {
            throw "无法查询正式版本：可能尚未发布、GitHub API 限流或网络不可达。请查看 $repo/releases。$($_.Exception.Message)"
        }
        $tag = [string]$release.tag_name
        if ($tag -notmatch '^[A-Za-z0-9._-]+$') { throw '发布标签格式不受支持，请到 Releases 手动下载。' }
        $base = "$repo/releases/download/$tag"
        $binary = Join-Path $tempDir $asset
        $checksums = Join-Path $tempDir 'checksums.txt'
        try {
            Invoke-WebRequest -UseBasicParsing -Uri "$base/$asset" -OutFile $binary -TimeoutSec 180
            Invoke-WebRequest -UseBasicParsing -Uri "$base/checksums.txt" -OutFile $checksums -TimeoutSec 60
        } catch {
            throw "无法下载 $asset 或 checksums.txt，已停止安装。请查看 $repo/releases/tag/$tag。$($_.Exception.Message)"
        }
        $pattern = '^([A-Fa-f0-9]{64})\s+\*?' + [regex]::Escape($asset) + '\s*$'
        $hashes = @(Get-Content -LiteralPath $checksums | ForEach-Object { if ($_ -match $pattern) { $Matches[1] } })
        if ($hashes.Count -ne 1) { throw '校验文件缺少当前二进制的唯一 SHA-256，已停止安装。' }
        $actual = (Get-FileHash -LiteralPath $binary -Algorithm SHA256).Hash
        if ($actual -ne $hashes[0]) { throw 'SHA-256 校验失败，已停止安装；现有版本未被修改。' }
        # list should return zero even when no optional development tools are installed.
        & $binary list | Out-Null
        if ($LASTEXITCODE -ne 0) { throw '发布文件无法在当前系统运行；现有版本未被修改。' }
        $installDir = Join-Path $env:LOCALAPPDATA 'Programs\AgentBoot'
        New-Item -ItemType Directory -Path $installDir -Force | Out-Null
        $destination = Join-Path $installDir 'agent-boot.exe'
        $staged = Join-Path $installDir ([IO.Path]::GetRandomFileName())
        Copy-Item -LiteralPath $binary -Destination $staged
        Move-Item -LiteralPath $staged -Destination $destination -Force
        $staged = $null
        $userPath = [Environment]::GetEnvironmentVariable('Path', 'User')
        $userEntries = @($userPath -split ';' | Where-Object { $_ })
        if ($userEntries -notcontains $installDir) {
            [Environment]::SetEnvironmentVariable('Path', ((@($installDir) + $userEntries) -join ';'), 'User')
        }
        # Prepend for this PowerShell session, including when an older binary is on PATH.
        $env:Path = $installDir + ';' + $env:Path
        Write-Host "`n已安装 $tag 到 $destination（SHA-256 已校验）。`n"
        & $destination doctor
        if ($LASTEXITCODE -ne 0) { Write-Host '`n环境检查发现缺失项；可通过 list 查看支持的工具，再按需安装。' }
        Write-Host "`n下一步可复制运行：`n  agent-boot install codex git --dry-run"
    } finally {
        Remove-Item -LiteralPath $tempDir -Recurse -Force -ErrorAction SilentlyContinue
        if ($staged) { Remove-Item -LiteralPath $staged -Force -ErrorAction SilentlyContinue }
    }
}

Install-AgentBoot
