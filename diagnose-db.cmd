@echo off
pushd "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0diagnose-db.ps1"
popd
echo.
pause
