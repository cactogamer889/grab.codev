@echo off
color 0A
title GrabCodev v2.1.4
cls
echo.
echo  ============================================
echo.
echo    G R A B C O D E V  -  AI Search Engine
echo.
echo  ============================================
echo.
echo   [!] Make sure LM Studio is running
echo       with a model loaded on port 1234
echo.
echo  ============================================
echo.
cd /d "%~dp0"
if not exist "client\dist" (
    echo   [ERROR] Build not found. Run build.bat first.
    echo.
    pause
    exit /b 1
)
echo   [*] Starting server...
echo.
node server.js
