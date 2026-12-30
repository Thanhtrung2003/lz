@echo off
chcp 65001 >nul
title Crestfall Dungeon - Local Server
cd /d "%~dp0"
echo ============================================
echo   CRESTFALL DUNGEON (2D Pixel Co-op Demo)
echo ============================================
echo Dang khoi dong server tai http://localhost:3000
echo De choi chung (toi da 4 nguoi), hay mo cung dia chi IP mang LAN.
echo Nhan Ctrl+C de dung server.
echo.
start "" "http://localhost:3000"
node server.js
pause
