from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session, joinedload
from app.audit import log_audit
from app.database import get_db
from app.dependencies import get_current_user, get_effective_permissions, require_permission
from app.models import Employee, EmployeePermission, Permission, TemporaryAccessRequest
from app.schemas import TempAccessCreate, TempAccessOut

router = APIRouter(prefix="/api/temporary-access", tags=["Временный доступ"])


def _to_out(r: TemporaryAccessRequest) -> TempAccessOut:
    out = TempAccessOut.model_validate(r)
    out.employee_name = f"{r.employee.last_name} {r.employee.first_name}" if r.employee else None
    out.requester_name = f"{r.requester.last_name} {r.requester.first_name}" if r.requester else None
    out.permission_name = r.permission.name if r.permission else None
    return out


@router.get("", response_model=list[TempAccessOut])
def list_temp_access(
    current_user: Employee = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    perms = get_effective_permissions(db, current_user)
    can_approve = (current_user.role and current_user.role.name == "Administrator") or ("approve_temp_access" in perms)
    q = db.query(TemporaryAccessRequest).options(
        joinedload(TemporaryAccessRequest.employee),
        joinedload(TemporaryAccessRequest.requester),
        joinedload(TemporaryAccessRequest.permission),
    )
    if not can_approve:
        q = q.filter(
            (TemporaryAccessRequest.employee_id == current_user.id)
            | (TemporaryAccessRequest.requested_by == current_user.id)
        )
    items = q.order_by(TemporaryAccessRequest.requested_at.desc()).all()
    return [_to_out(i) for i in items]


@router.post("", response_model=TempAccessOut, status_code=status.HTTP_201_CREATED)
def create_temp_access(
    data: TempAccessCreate,
    request: Request,
    current_user: Employee = Depends(require_permission("request_temp_access")),
    db: Session = Depends(get_db),
):
    target_emp_id = data.employee_id or current_user.id
    if not db.query(Employee).filter(Employee.id == target_emp_id).first():
        raise HTTPException(status_code=404, detail="Сотрудник не найден")
    if not db.query(Permission).filter(Permission.id == data.permission_id).first():
        raise HTTPException(status_code=404, detail="Разрешение не найдено")
    if data.expires_at <= datetime.now(timezone.utc):
        raise HTTPException(status_code=400, detail="Срок действия должен быть в будущем")
    req = TemporaryAccessRequest(
        employee_id=target_emp_id,
        permission_id=data.permission_id,
        requested_by=current_user.id,
        reason=data.reason,
        expires_at=data.expires_at,
        status="pending",
    )
    db.add(req)
    db.commit()
    req = (
        db.query(TemporaryAccessRequest)
        .options(
            joinedload(TemporaryAccessRequest.employee),
            joinedload(TemporaryAccessRequest.requester),
            joinedload(TemporaryAccessRequest.permission),
        )
        .filter(TemporaryAccessRequest.id == req.id)
        .first()
    )
    log_audit(
        db,
        employee_id=current_user.id,
        action="create",
        entity_type="temporary_access_request",
        entity_id=req.id,
        new_data={"employee_id": target_emp_id, "permission_id": data.permission_id, "reason": data.reason},
        request=request,
    )
    return _to_out(req)


@router.post("/{req_id}/approve", response_model=TempAccessOut)
def approve_temp_access(
    req_id: int,
    request: Request,
    current_user: Employee = Depends(require_permission("approve_temp_access")),
    db: Session = Depends(get_db),
):
    req = (
        db.query(TemporaryAccessRequest)
        .options(
            joinedload(TemporaryAccessRequest.employee),
            joinedload(TemporaryAccessRequest.requester),
            joinedload(TemporaryAccessRequest.permission),
        )
        .filter(TemporaryAccessRequest.id == req_id)
        .first()
    )
    if not req:
        raise HTTPException(status_code=404, detail="Запрос не найден")
    if req.status != "pending":
        raise HTTPException(status_code=400, detail="Запрос уже обработан")
    req.status = "approved"
    req.approved_by = current_user.id
    req.approved_at = datetime.now(timezone.utc)

    # Automatically grant individual permission
    ep = EmployeePermission(
        employee_id=req.employee_id,
        permission_id=req.permission_id,
        granted_by=current_user.id,
        expires_at=req.expires_at,
        is_active=True,
    )
    db.add(ep)
    db.commit()
    db.refresh(req)
    log_audit(
        db,
        employee_id=current_user.id,
        action="approve",
        entity_type="temporary_access_request",
        entity_id=req.id,
        new_data={"status": "approved", "employee_permission_id": ep.id},
        request=request,
    )
    return _to_out(req)


@router.post("/{req_id}/reject", response_model=TempAccessOut)
def reject_temp_access(
    req_id: int,
    request: Request,
    current_user: Employee = Depends(require_permission("approve_temp_access")),
    db: Session = Depends(get_db),
):
    req = (
        db.query(TemporaryAccessRequest)
        .options(
            joinedload(TemporaryAccessRequest.employee),
            joinedload(TemporaryAccessRequest.requester),
            joinedload(TemporaryAccessRequest.permission),
        )
        .filter(TemporaryAccessRequest.id == req_id)
        .first()
    )
    if not req:
        raise HTTPException(status_code=404, detail="Запрос не найден")
    if req.status != "pending":
        raise HTTPException(status_code=400, detail="Запрос уже обработан")
    req.status = "rejected"
    req.approved_by = current_user.id
    req.approved_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(req)
    log_audit(
        db,
        employee_id=current_user.id,
        action="reject",
        entity_type="temporary_access_request",
        entity_id=req.id,
        new_data={"status": "rejected"},
        request=request,
    )
    return _to_out(req)
