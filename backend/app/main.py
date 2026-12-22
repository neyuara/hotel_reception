from contextlib import asynccontextmanager
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from app.audit import get_client_ip
from app.config import settings
from app.database import Base, SessionLocal, engine
from app.models import IpWhitelist
from app.routers import (
    audit_logs,
    auth,
    dashboard,
    employees,
    guests,
    ip_whitelist,
    roles,
    rooms,
    shift_swaps,
    shifts,
    skills,
    stays,
    temp_access,
)
from app.seed import seed_database


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_database(db)
    finally:
        db.close()
    yield


app = FastAPI(
    title="Hotel Reception API",
    description="REST API системы управления ресепшеном отеля (FastAPI + SQLAlchemy + PostgreSQL/SQLite)",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def ip_whitelist_middleware(request: Request, call_next):
    if settings.IP_WHITELIST_ENABLED and not request.url.path.startswith(("/health", "/docs", "/openapi.json")):
        client_ip = get_client_ip(request)
        db = SessionLocal()
        try:
            allowed = (
                db.query(IpWhitelist)
                .filter(IpWhitelist.ip_address == client_ip, IpWhitelist.is_active == True)  # noqa: E712
                .first()
            )
            if not allowed:
                return JSONResponse(
                    status_code=403,
                    content={"detail": f"Доступ с IP-адреса {client_ip} запрещён"},
                )
        finally:
            db.close()
    return await call_next(request)


@app.get("/health", tags=["Система"])
def health_check():
    return {"status": "ok", "service": "Hotel Reception API"}


app.include_router(auth.router)
app.include_router(dashboard.router)
app.include_router(guests.router)
app.include_router(rooms.router)
app.include_router(stays.router)
app.include_router(employees.router)
app.include_router(roles.router)
app.include_router(skills.router)
app.include_router(shifts.router)
app.include_router(shift_swaps.router)
app.include_router(temp_access.router)
app.include_router(audit_logs.router)
app.include_router(ip_whitelist.router)
