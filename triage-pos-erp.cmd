@echo off
pushd "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0triage-pos-erp.ps1"
popd
echo.
pause
