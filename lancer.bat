@echo off
chcp 65001 >nul
title Assistant Lago - Lancer
cd /d "%~dp0"
where node >nul 2>nul || (echo Installez Node.js LTS depuis https://nodejs.org puis relancez. & pause & exit /b 1)
if not exist node_modules call npm install
call npm start
