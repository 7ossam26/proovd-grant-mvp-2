@echo off
setlocal
cd /d "%~dp0"
set NODE_ENV=development
set VITE_PITCH_DEMO=false
if "%1"=="stop" (
 node --import tsx tools/pilot-local.mjs stop
 exit /b
)
if not exist "node_modules\tsx" call npm ci || exit /b 1
call npm run build --workspace=@proovd/frontend || exit /b 1
node --import tsx tools/pilot-local.mjs
