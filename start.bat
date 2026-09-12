@echo off
setlocal EnableExtensions
cd /d "%~dp0"
title MuloCoin Dashboard - Start
echo.
echo ============================================
echo    MuloCoin Dashboard - Start
echo ============================================
echo.
where node >nul 2>nul
if errorlevel 1 (
    echo [ERROR] Node.js is not installed or not on PATH.
    echo         Download it from https://nodejs.org
    pause
    exit /b 1
)
if not exist "node_modules" (
    echo [1/3] Installing dependencies...
    call npm install
    if errorlevel 1 (
        echo [ERROR] npm install failed.
        pause
        exit /b 1
    )
) else (
    echo [1/3] Dependencies already installed.
)
if not exist ".next\BUILD_ID" (
    echo [2/3] Building production bundle...
    call npm run build
    if errorlevel 1 (
        echo [ERROR] Build failed.
        pause
        exit /b 1
    )
) else (
    echo [2/3] Production build already present.
)
echo [3/3] Starting server on http://localhost:3000
echo:
start "" "http://localhost:3000"
call npm run start
echo.
echo Server stopped.
pause
endlocal