# ============================================================
# AI_HELPDESK 一键自检（发布/变更前必跑）
# 用法：powershell -ExecutionPolicy Bypass -File scripts\check.ps1
# ============================================================
param([switch]$SkipServer)
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root
$pass = $true
$apiBase = "http://127.0.0.1:4173"

Write-Host "== AI_HELPDESK 一键自检 ==" -ForegroundColor Cyan
function Step($name) { Write-Host "`n[$name]" -ForegroundColor Magenta }

# ---------- 1/5 语法检查 ----------
Step "1/5 语法检查"
$files = @("js\data.js","js\api.js","js\ui.js","js\chat.js","js\app.js","server.mjs","scripts\smoke-seed.cjs","scripts\cron-test.mjs")
foreach ($f in $files) {
  node --check $f 2>$null
  if ($LASTEXITCODE -eq 0) { Write-Host "  OK   $f" } else { Write-Host "  FAIL $f"; $pass = $false }
}

# ---------- 2/5 种子数据冒烟 ----------
Step "2/5 种子数据冒烟"
node scripts\smoke-seed.cjs
if ($LASTEXITCODE -ne 0) { $pass = $false }

# ---------- 3/5 cron 逻辑单测 ----------
Step "3/5 cron 逻辑单测"
node scripts\cron-test.mjs
if ($LASTEXITCODE -ne 0) { $pass = $false }

# ---------- 4/5 API 链路 ----------
Step "4/5 API 链路"
$proc = $null
try {
  $null = Invoke-RestMethod -Uri "$apiBase/api/pulse" -TimeoutSec 3
  Write-Host "  检测到运行中的服务: $apiBase"
} catch {
  Write-Host "  未检测到运行服务，临时启动 (端口 4174)…"
  $proc = Start-Process node -ArgumentList "server.mjs","4174" -PassThru -WindowStyle Hidden -WorkingDirectory $root
  Start-Sleep -Seconds 1
  $apiBase = "http://127.0.0.1:4174"
}
try {
  $s = Invoke-RestMethod -Uri "$apiBase/api/state" -TimeoutSec 5
  Write-Host "  state: empty=$($s.empty) ok=$($s.ok)"
  $c = Invoke-RestMethod -Uri "$apiBase/api/chat" -Method POST -ContentType "application/json" -Body '{"messages":[{"role":"user","content":"hi"}]}' -TimeoutSec 15
  Write-Host "  chat(无key): error=$($c.error)（预期 NO_KEY 或正常）"
} catch { Write-Host "  FAIL API: $($_.Exception.Message)"; $pass = $false }

# ---------- 5/5 静态资源 ----------
Step "5/5 静态资源"
foreach ($p in @("/","css/style.css","js/app.js","js/chat.js","js/api.js")) {
  $u = if ($p -eq "/") { "$apiBase/" } else { "$apiBase/$p" }
  try {
    $r = Invoke-WebRequest -Uri $u -UseBasicParsing -TimeoutSec 5
    Write-Host "  $p -> $($r.StatusCode)"
  } catch { Write-Host "  FAIL $p : $($_.Exception.Message)"; $pass = $false }
}
if ($proc) { Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue; Write-Host "  临时服务已停止" }

# ---------- 结果 ----------
Write-Host ""
if ($pass) { Write-Host "=== 全部通过 ✔ 可以发布 ===" -ForegroundColor Green; exit 0 }
else { Write-Host "=== 存在失败 ✘ 请修复后重跑 ===" -ForegroundColor Red; exit 1 }


