@echo off
pushd "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0baseline-migrations.ps1"
popd
echo.
pause
