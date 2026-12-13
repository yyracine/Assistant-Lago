@echo off
chcp 65001 >nul
title Assistant Lago - Gerar executavel
cd /d "%~dp0"
where node >nul 2>nul || (echo Instale o Node.js LTS em https://nodejs.org e rode de novo. & pause & exit /b 1)
taskkill /f /im Assistant Lago.exe >nul 2>nul
call npm install || (echo Falha no npm install & pause & exit /b 1)
call npm run dist || (echo Falha ao gerar o executavel & pause & exit /b 1)
echo.
echo Pronto! Veja a pasta "dist": instalador (Setup) e versao portatil.
start "" "%~dp0dist"
pause
