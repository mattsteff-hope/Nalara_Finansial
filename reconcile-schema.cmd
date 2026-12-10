@echo off
pushd "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0reconcile-schema.ps1"
popd
echo.
pause
