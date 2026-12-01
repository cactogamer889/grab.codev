@echo off
color 0A
title GrabCodev - Building...
cls
echo.
echo  ============================================
echo.
echo    G R A B C O D E V  -  Building
echo.
echo  ============================================
echo.
cd /d "%~dp0"
echo   [1/2] Installing dependencies...
cd client
call npm install
if %errorlevel% neq 0 (
    echo.
    echo   [ERROR] Failed to install dependencies
    pause
    exit /b 1
)
echo.
echo   [2/2] Building for production...
call npm run build
if %errorlevel% neq 0 (
    echo.
    echo   [ERROR] Build failed
    pause
    exit /b 1
)
echo.
echo  ============================================
echo   [OK] Build complete! Run run.bat to start.
echo  ============================================
echo.
pause
