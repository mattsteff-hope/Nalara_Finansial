@echo off
pushd "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0db-schema-check.ps1"
popd
echo.
pause
