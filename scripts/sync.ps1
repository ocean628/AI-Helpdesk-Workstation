# ============================================================
# 一键同步到 GitHub（日常更新 / 版本发布）
# 用法：
#   日常更新:      powershell -ExecutionPolicy Bypass -File scripts\sync.ps1 -Message "修复 xxx"
#   版本发布:      powershell -ExecutionPolicy Bypass -File scripts\sync.ps1 -Tag -TagName v0.2.0 -Message "新增 OA 对接"
#   跳过自检:      ... -SkipCheck
# ============================================================
param(
  [string]$Message = "",
  [switch]$Tag,
  [string]$TagName = "",
  [switch]$SkipCheck
)
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

Write-Host "== 同步到 GitHub ==" -ForegroundColor Cyan

# ---------- 0. git 仓库检查 ----------
if (-not (Test-Path ".git")) {
  Write-Host "[ERR] 尚未初始化 git 仓库。" -ForegroundColor Red
  Write-Host "      首次发布请先执行:" -ForegroundColor Yellow
  Write-Host "        git init"
  Write-Host "        git add -A"
  Write-Host "        git commit -m 'init'"
  exit 1
}

# ---------- 1. 用户身份检查 ----------
$uname = git config user.name
$uemail = git config user.email
if (-not $uname -or -not $uemail) {
  Write-Host "[ERR] 未配置 git 身份。请先执行:" -ForegroundColor Red
  Write-Host "  git config user.name \"你的名字\""
  Write-Host "  git config user.email \"你的邮箱\""
  exit 1
}

# ---------- 2. 安全检查：data/ 绝不能被跟踪（API Key + 工单数据） ----------
$tracked = git ls-files "data/"
if ($tracked) {
  Write-Host "[ERR] 检测到 data/ 已被 git 跟踪！可能泄露 API Key 或工单数据。" -ForegroundColor Red
  Write-Host "      处理: git rm -r --cached data   (仅取消跟踪，不删文件)" -ForegroundColor Yellow
  exit 1
}
$staged = git diff --cached --name-only | Where-Object { $_ -like "data/*" }
if ($staged) {
  Write-Host "[ERR] 暂存区包含 data/ 文件，已中止。请先: git reset" -ForegroundColor Red
  exit 1
}

# ---------- 3. 许可证检查 ----------
if (-not (Test-Path "LICENSE")) {
  Write-Host "[WARN] 仓库还没有 LICENSE 文件！开源必须选一个许可证（建议 MIT）。" -ForegroundColor Yellow
  Write-Host "       生成: https://choosealicense.com/ 或运行 git 后手动添加" -ForegroundColor Yellow
}

# ---------- 4. 发布前自检 ----------
if (-not $SkipCheck) {
  Write-Host "[..] 发布前自检 (scripts/check.ps1)..."
  & powershell -NoProfile -ExecutionPolicy Bypass -File "scripts\check.ps1"
  if ($LASTEXITCODE -ne 0) {
    Write-Host "[ERR] 自检未通过，已中止同步。请修复后重试。" -ForegroundColor Red
    exit 1
  }
}

# ---------- 5. 提交 ----------
git add -A
$commitMsg = if ($Message) { $Message } else { "update: $(Get-Date -Format 'yyyy-MM-dd HH:mm')" }
git commit -m $commitMsg
if ($LASTEXITCODE -ne 0) {
  Write-Host "[WARN] 没有可提交的变更（或提交失败）。" -ForegroundColor Yellow
}

# ---------- 6. 版本 tag（发布时） ----------
if ($Tag) {
  $tagName = if ($TagName) { $TagName } else { "v$(Get-Date -Format 'yyyy.MM.dd')" }
  git tag $tagName
  if ($LASTEXITCODE -eq 0) {
    git push origin $tagName
    Write-Host "[OK] tag $tagName 已推送" -ForegroundColor Green
  }
}

# ---------- 7. 推送 ----------
git push origin HEAD
if ($LASTEXITCODE -eq 0) {
  Write-Host "[OK] 已同步到 Gitee ✔" -ForegroundColor Green
} else {
  Write-Host "[ERR] 推送 Gitee 失败。可能原因:" -ForegroundColor Red
  Write-Host "      1. 还没创建 Gitee 仓库或 remote 未配置: git remote add origin https://gitee.com/你的用户名/AI-Helpdesk-Workstation.git"
  Write-Host "      2. 需要登录（会提示输入 Gitee 账号密码）"
}
# 额外推送到 GitHub（SSH-over-443，网络好时生效）
Write-Host "[..] 推送 GitHub (SSH)..."
git push github HEAD 2>$null
if ($LASTEXITCODE -eq 0) {
  Write-Host "[OK] 已同步到 GitHub ✔" -ForegroundColor Green
} else {
  Write-Host "[WARN] GitHub 推送未完成（网络/认证问题）。可稍后手动执行: git push github main" -ForegroundColor Yellow
}


