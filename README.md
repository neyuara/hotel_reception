# Hotel Reception — Система управления ресепшеном отеля

Полноценный проект: **Backend (Python + FastAPI + SQLAlchemy + PostgreSQL/SQLite)** + **Frontend (React + TypeScript + Vite)** + **командные скрипты запуска**.

## Структура проекта
- `backend/` — FastAPI API со всеми 15 таблицами БД, JWT-авторизацией, RBAC + индивидуальными разрешениями, белым списком IP и журналом аудита.
- `frontend/` — Веб-интерфейс на React + TypeScript (светлая минималистичная тема, русский язык, все 13 разделов из ТЗ).
- `scripts/` — Командный пакет для быстрого запуска (`.bat` для Windows, `.sh` для Linux/macOS).
- `docker-compose.yml` — Запуск PostgreSQL + Backend в Docker.

## Быстрый запуск (Windows)
1. Убедитесь, что установлены **Python 3.11+** и **Node.js 18+**.
2. Откройте папку `scripts/` и запустите двойным кликом:
   - `run_backend.bat` — только Backend (автоматически создаст `venv`, установит зависимости, создаст БД и заполнит тестовыми данными).
   - `run_frontend.bat` — только Frontend.
   - `run_all.bat` — запустит Backend и Frontend одновременно.

## Быстрый запуск (Linux / macOS)
```bash
chmod +x scripts/*.sh
./scripts/run_all.sh
```

## Подключение PostgreSQL
По умолчанию для мгновенного старта используется локальная SQLite (`backend/.env`).
Чтобы переключиться на PostgreSQL:
1. Откройте `backend/.env` и замените `DATABASE_URL` на:
   `DATABASE_URL=postgresql+psycopg2://postgres:postgres@localhost:5432/hotel_reception`
2. Либо запустите `docker compose up --build` из корня проекта.

## Проверка работы
- **Health-check API:** http://localhost:8000/health
- **Интерактивная документация Swagger UI:** http://localhost:8000/docs
- **Веб-приложение (Frontend):** http://localhost:5173

## Тестовые учётные записи (создаются автоматически)
| Роль | Логин | Пароль |
|---|---|---|
| Administrator | `admin` | `admin123` |
| Senior | `senior` | `senior123` |
| Receptionist | `reception` | `reception123` |
