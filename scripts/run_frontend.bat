@echo off
chcp 65001 >nul
cd /d "%~dp0..\frontend"

if not exist ".env" (
    copy .env.example .env >nul
)

if not exist "node_modules" (
    echo Установка зависимостей Frontend...
    call npm install
)

echo Запуск React Frontend на http://localhost:5173...
call npm run dev
pause
