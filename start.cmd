@echo off
rem Double-click to start Bid Builder on Windows. Installs Docker Desktop if needed.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0start.ps1" %*
echo.
pause
