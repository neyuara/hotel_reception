@echo off
cd /d "%~dp0..\frontend"

if not exist ".env" (
    if exist ".env.example" (
        copy ".env.example" ".env" >nul
    )
)

echo Installing dependencies...
call npm install

echo Starting frontend server...
call npm run dev
pause
