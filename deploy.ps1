# deploy.ps1 - LexiLearn 本地打包上传部署脚本（Windows / PowerShell）
# 功能：本地构建生产产物 -> 打包 tar.gz -> 上传到服务器 -> 解压 -> 重载 Nginx
#
# 用法：
#   .\deploy.ps1 -Server "user@1.2.3.4"
#   .\deploy.ps1 -Server "user@1.2.3.4" -RemoteDir "/var/www/lexilearn"
#
# 前置条件：
#   1. 服务器上已按部署说明配好 Nginx 站点和 HTTPS（本项目语音识别要求 HTTPS）
#   2. 已配置 SSH 密钥登录（未配置时首次运行会提示输入服务器密码）
#   3. 本地为 Windows 10+（自带 tar.exe 和 scp.exe）

param(
    [Parameter(Mandatory = $true, HelpMessage = "服务器地址，如 root@1.2.3.4")]
    [string]$Server,

    [Parameter(Mandatory = $false)]
    [string]$RemoteDir = "/var/www/lexilearn"
)

$ErrorActionPreference = "Stop"
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$distDir = Join-Path $scriptDir "dist"
$tarball = Join-Path $env:TEMP "lexilearn-dist.tar.gz"

Write-Host ""
Write-Host "==== LexiLearn 本地打包上传部署 ====" -ForegroundColor Cyan
Write-Host "服务器  : $Server"
Write-Host "目标目录: $RemoteDir"
Write-Host ""

# 0. 检查本地依赖工具
Write-Host "[0/5] 检查本地工具..." -ForegroundColor Yellow
foreach ($tool in @("tar", "scp", "ssh")) {
    if (-not (Get-Command $tool -ErrorAction SilentlyContinue)) {
        Write-Host "[失败] 缺少命令 '$tool'，Windows 10+ 应自带，请检查 PATH" -ForegroundColor Red
        exit 1
    }
}

# 1. 构建生产产物
Write-Host "[1/5] 构建生产产物..." -ForegroundColor Yellow
Push-Location $scriptDir
npm run build
$buildOk = $LASTEXITCODE
Pop-Location
if ($buildOk -ne 0) {
    Write-Host "[失败] 构建出错，部署中止" -ForegroundColor Red
    exit 1
}

# 2. 本地打包 dist 为 tar.gz
Write-Host "[2/5] 打包 dist 目录..." -ForegroundColor Yellow
if (Test-Path $tarball) {
    Remove-Item $tarball -Force
}
# 在 dist 内打包，使压缩包根即站点根（index.html 在压缩包根）
Push-Location $distDir
tar -czf $tarball .
$packOk = $LASTEXITCODE
Pop-Location
if ($packOk -ne 0 -or -not (Test-Path $tarball)) {
    Write-Host "[失败] 打包失败" -ForegroundColor Red
    exit 1
}
$tarballSize = (Get-Item $tarball).Length / 1KB
Write-Host "     打包完成：$([math]::Round($tarballSize, 1)) KB"

# 3. 确保远程目录存在且当前用户可写
Write-Host "[3/5] 检查服务器目录..." -ForegroundColor Yellow
$remoteUser = (ssh $Server "whoami" 2>$null | Select-Object -Last 1).Trim()
if (-not $remoteUser) {
    Write-Host "[失败] 无法连接服务器，请检查 SSH 配置" -ForegroundColor Red
    exit 1
}
ssh $Server "sudo mkdir -p '$RemoteDir' && sudo chown -R '$remoteUser' '$RemoteDir'"
if ($LASTEXITCODE -ne 0) {
    Write-Host "[失败] 服务器目录准备失败" -ForegroundColor Red
    exit 1
}

# 4. 上传并解压
Write-Host "[4/5] 上传并解压到 $Server ..." -ForegroundColor Yellow
scp $tarball "$($Server):/tmp/lexilearn-dist.tar.gz"
if ($LASTEXITCODE -ne 0) {
    Write-Host "[失败] 文件上传失败" -ForegroundColor Red
    exit 1
}
ssh $Server "tar -xzf /tmp/lexilearn-dist.tar.gz -C '$RemoteDir' && rm /tmp/lexilearn-dist.tar.gz"
if ($LASTEXITCODE -ne 0) {
    Write-Host "[失败] 服务器解压失败" -ForegroundColor Red
    exit 1
}

# 5. 重载 Nginx
Write-Host "[5/5] 重载 Nginx..." -ForegroundColor Yellow
ssh $Server "sudo systemctl reload nginx"
if ($LASTEXITCODE -ne 0) {
    Write-Host "[警告] Nginx 重载失败，请手动在服务器上检查" -ForegroundColor Yellow
} else {
    Write-Host ""
    Write-Host "部署完成！请打开 https://你的域名 查看。" -ForegroundColor Green
}
