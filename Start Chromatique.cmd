@echo off
setlocal
cd /d "%~dp0"
where dotnet >nul 2>&1
if errorlevel 1 (
  echo Please install the .NET 9 SDK from https://dotnet.microsoft.com/download/dotnet/9.0
  pause
  exit /b 1
)
echo Building Chromatique...
dotnet build Chromatique.csproj --nologo
if errorlevel 1 (
  echo Build failed. See README.md for help.
  pause
  exit /b 1
)
echo.
echo Open http://localhost:5188 in your browser.
echo Keep this window open while using Chromatique. Press Ctrl+C to stop.
set ASPNETCORE_URLS=http://localhost:5188
dotnet bin\Debug\net9.0\Chromatique.dll
pause
