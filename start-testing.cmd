@echo off
setlocal
pushd "%~dp0" || exit /b 1
set "PROOVD_TEST_ROOT=%CD%"

call :responds http://127.0.0.1:5186/
if errorlevel 1 (
  echo Starting the image compression demo...
  powershell.exe -NoProfile -Command "Start-Process -FilePath (Get-Command python.exe -ErrorAction Stop).Source -ArgumentList 'tools/image-lab/server.py' -WorkingDirectory $env:PROOVD_TEST_ROOT -WindowStyle Hidden -RedirectStandardOutput (Join-Path $env:TEMP 'proovd-image-lab.log') -RedirectStandardError (Join-Path $env:TEMP 'proovd-image-lab-errors.log') -ErrorAction Stop"
)
call :ready http://127.0.0.1:5186/
if errorlevel 1 (
  echo The image demo could not start. Check "%TEMP%\proovd-image-lab-errors.log".
  goto :failed
)
echo Image demo ready at http://localhost:5186/
if /i not "%~1"=="--no-browser" start "" "http://localhost:5186/"

echo Building and starting the current Proovd app and profile reader...
docker compose up -d --build app reels-reader || goto :failed
call :responds http://127.0.0.1:5173/admin
if errorlevel 1 (
  echo Starting the Proovd test app...
  powershell.exe -NoProfile -Command "Start-Process -FilePath (Get-Command node.exe -ErrorAction Stop).Source -ArgumentList '../node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','5173','--strictPort' -WorkingDirectory (Join-Path $env:PROOVD_TEST_ROOT 'frontend') -WindowStyle Hidden -RedirectStandardOutput (Join-Path $env:TEMP 'proovd-test-vite.log') -RedirectStandardError (Join-Path $env:TEMP 'proovd-test-vite-err.log') -ErrorAction Stop"
)
call :ready http://127.0.0.1:5173/healthz
if errorlevel 1 (
  echo The test app could not reach its API. Check Docker Desktop and "%TEMP%\proovd-test-vite-err.log".
  goto :failed
)
echo Admin ready at http://localhost:5173/admin
popd
exit /b 0

:responds
curl.exe --noproxy "*" --fail --silent --max-time 2 --output NUL "%~1"
exit /b %errorlevel%

:ready
for /l %%i in (1,1,20) do (
  call :responds "%~1"
  if not errorlevel 1 exit /b 0
  powershell.exe -NoProfile -Command "Start-Sleep -Seconds 1"
)
exit /b 1

:failed
if /i not "%~1"=="--no-browser" pause
popd
exit /b 1
