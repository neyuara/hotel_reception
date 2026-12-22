from typing import Any
from fastapi import Request
from sqlalchemy.orm import Session
from app.models import AuditLog


def get_client_ip(request: Request | None) -> str | None:
    if not request:
        return None
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else None


def log_audit(
    db: Session,
    *,
    employee_id: int | None,
    action: str,
    entity_type: str,
    entity_id: int | None = None,
    old_data: dict[str, Any] | None = None,
    new_data: dict[str, Any] | None = None,
    request: Request | None = None,
) -> AuditLog:
    entry = AuditLog(
        employee_id=employee_id,
        action=action,
        entity_type=entity_type,
        entity_id=entity_id,
        old_data=old_data,
        new_data=new_data,
        ip_address=get_client_ip(request),
    )
    db.add(entry)
    db.commit()
    return entry
