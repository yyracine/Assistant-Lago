@echo off
chcp 65001 >nul
title Assistant Lago - Générer l'exécutable
cd /d "%~dp0"
where node >nul 2>nul || (echo Installez Node.js LTS depuis https://nodejs.org puis relancez. & pause & exit /b 1)
taskkill /f /im Assistant Lago.exe >nul 2>nul
call npm install || (echo Échec de npm install & pause & exit /b 1)
call npm run dist || (echo Échec de la génération de l'exécutable & pause & exit /b 1)
echo.
echo Terminé ! Voir le dossier "dist" : installateur (Setup) et version portable.
start "" "%~dp0dist"
pause
