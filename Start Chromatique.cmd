@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
  echo Please install Node.js from https://nodejs.org/
  pause
  exit /b 1
)
echo Open http://localhost:5188 in your browser.
echo Keep this window open while using Chromatique. Press Ctrl+C to stop.
node scripts\serve.mjs
pause
