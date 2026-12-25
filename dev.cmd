@echo off
rem Starts the fnx-home live page in this window.
setlocal
set "APP=%~dp0app"
if not defined FNX_DEV_PORT set "FNX_DEV_PORT=7801"

if not exist "%APP%\node_modules" (
  echo Missing %APP%\node_modules. Run "npm install" in app\ first.
  pause
  exit /b 1
)

echo fnx-home dev page: http://127.0.0.1:%FNX_DEV_PORT%/
title fnx-home dev
cd /d "%APP%"
call npx vite --host 127.0.0.1 --port %FNX_DEV_PORT% --strictPort
pause
