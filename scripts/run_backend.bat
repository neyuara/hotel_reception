@echo off
chcp 65001 >nul
setlocal

cd /d "%~dp0..\backend"

if not exist ".env" (
    if exist ".env.example" (
        copy ".env.example" ".env" >nul
        echo [setup] Created .env from .env.example
    ) else (
        echo [error] .env.example not found. Create backend\.env first.
        pause
        exit /b 1
    )
)

if not exist "venv\Scripts\python.exe" (
    echo [setup] Creating Python virtual environment...
    where py >nul 2>nul
    if %errorlevel%==0 (
        py -3 -m venv venv
    ) else (
        python -m venv venv
    )
    if errorlevel 1 (
        echo [error] Failed to create venv. Install Python 3.11+ and retry.
        pause
        exit /b 1
    )
)

echo [setup] Installing backend dependencies...
"venv\Scripts\python.exe" -m pip install --upgrade pip
"venv\Scripts\python.exe" -m pip install -r requirements.txt
if errorlevel 1 (
    echo [error] Dependency installation failed.
    pause
    exit /b 1
)

echo.
echo [run] Backend: http://localhost:8000
echo [run] Swagger: http://localhost:8000/docs
echo.
"venv\Scripts\python.exe" -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
pause
