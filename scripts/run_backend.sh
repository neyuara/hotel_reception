#!/usr/bin/env bash
set -e
cd "$(dirname "$0")/../backend"

[ ! -f .env ] && cp .env.example .env

if [ ! -d venv ]; then
  echo "Создание виртуального окружения Python..."
  python3 -m venv venv
fi

source venv/bin/activate
pip install -r requirements.txt

echo "Запуск FastAPI Backend на http://localhost:8000 (Swagger: http://localhost:8000/docs)..."
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
