@echo off
title AI_HELPDESK WORKSTATION
cd /d "%~dp0"

rem --- check if server already running on :4173 ---
netstat -ano | findstr /c:":4173" | findstr /c:"LISTENING" >nul 2>&1
if %errorlevel%==0 (
  echo [OK] Server already running on :4173
) else (
  echo [..] Starting local server...
  start "" /min node server.mjs 4173
  timeout /t 2 /nobreak >nul
)

rem --- open workstation in default browser ---
start "" "http://127.0.0.1:4173"
exit /b 0
