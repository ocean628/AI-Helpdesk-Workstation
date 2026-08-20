# ============================================================
# Install AI_HELPDESK Workstation autostart (one-time setup)
# 将工作台加入开机自启：登录时自动启动服务并打开浏览器
# 用法：右键"使用 PowerShell 运行"，或：
#   powershell -ExecutionPolicy Bypass -File install-autostart.ps1
# 卸载：删除 启动文件夹 里的 "AI_Helpdesk_Workstation.lnk"
# ============================================================
$ErrorActionPreference = 'Stop'
$dir = Split-Path -Parent $MyInvocation.MyCommand.Path
$bat = Join-Path $dir 'start.bat'

if (-not (Test-Path $bat)) {
  Write-Host '[FAIL] start.bat not found next to this script.' -ForegroundColor Red
  exit 1
}

$startup = [Environment]::GetFolderPath('Startup')
$lnk = Join-Path $startup 'AI_Helpdesk_Workstation.lnk'

$ws = New-Object -ComObject WScript.Shell
$sc = $ws.CreateShortcut($lnk)
$sc.TargetPath = $bat
$sc.WorkingDirectory = $dir
$sc.WindowStyle = 7   # minimized
$sc.Description = 'AI_HELPDESK Workstation - auto start server + open browser'
$sc.Save()

Write-Host "[OK] Autostart installed:" -ForegroundColor Green
Write-Host "     $lnk"
Write-Host ""
Write-Host "It will start automatically on your next login."
Write-Host "To remove: delete the shortcut above."

