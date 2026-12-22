@echo off
chcp 65001 >nul
cd /d "%~dp0..\backend"

if not exist ".env" (
    copy .env.example .env >nul
)

if not exist "venv" (
    echo Создание виртуального окружения Python...
    python -m venv venv
)

call venv\Scripts\activate.bat
echo Установка зависимостей Backend...
pip install -r requirements.txt

echo Запуск FastAPI Backend на http://localhost:8000 (Swagger: http://localhost:8000/docs)...
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
pause
