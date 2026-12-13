@echo off
chcp 65001 >nul
title Assistant Lago - Rodar
cd /d "%~dp0"
where node >nul 2>nul || (echo Instale o Node.js LTS em https://nodejs.org e rode de novo. & pause & exit /b 1)
if not exist node_modules call npm install
call npm start
