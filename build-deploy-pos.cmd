@echo off
pushd "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0build-deploy-pos.ps1"
popd
echo.
pause
