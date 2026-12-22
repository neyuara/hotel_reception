from datetime import datetime
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session, joinedload
from app.database import get_db
from app.dependencies import require_permission
from app.models import AuditLog, Employee
from app.schemas import AuditLogOut

router = APIRouter(prefix="/api/audit-logs", tags=["Журнал аудита"])


@router.get("", response_model=list[AuditLogOut])
def list_audit_logs(
    employee_id: int | None = None,
    action: str | None = None,
    entity_type: str | None = None,
    date_from: datetime | None = None,
    date_to: datetime | None = None,
    limit: int = Query(default=100, le=500),
    current_user: Employee = Depends(require_permission("view_audit_logs")),
    db: Session = Depends(get_db),
):
    q = db.query(AuditLog).options(joinedload(AuditLog.employee))
    if employee_id is not None:
        q = q.filter(AuditLog.employee_id == employee_id)
    if action:
        q = q.filter(AuditLog.action.ilike(f"%{action}%"))
    if entity_type:
        q = q.filter(AuditLog.entity_type.ilike(f"%{entity_type}%"))
    if date_from:
        q = q.filter(AuditLog.created_at >= date_from)
    if date_to:
        q = q.filter(AuditLog.created_at <= date_to)

    logs = q.order_by(AuditLog.created_at.desc()).limit(limit).all()
    res = []
    for log in logs:
        out = AuditLogOut.model_validate(log)
        out.employee_name = f"{log.employee.last_name} {log.employee.first_name}" if log.employee else "Система"
        res.append(out)
    return res
