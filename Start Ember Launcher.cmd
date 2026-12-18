@echo off
cd /d "%~dp0"
call npx electron-vite build && call npx electron .
