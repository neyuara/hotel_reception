@echo off
chcp 65001 >nul
echo Запуск Hotel Reception (Backend + Frontend)...
start "Hotel Reception - Backend" cmd /k "%~dp0run_backend.bat"
timeout /t 3 /nobreak >nul
start "Hotel Reception - Frontend" cmd /k "%~dp0run_frontend.bat"
