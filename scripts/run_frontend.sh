#!/usr/bin/env bash
set -e
cd "$(dirname "$0")/../frontend"

[ ! -f .env ] && cp .env.example .env
[ ! -d node_modules ] && npm install

echo "Запуск React Frontend на http://localhost:5173..."
npm run dev
