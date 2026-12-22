from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session, joinedload
from app.audit import log_audit
from app.database import get_db
from app.dependencies import get_current_user, require_permission
from app.models import Employee, EmployeePermission, Permission, Role, RolePermission
from app.schemas import (
    EmployeePermissionCreate,
    EmployeePermissionOut,
    PermissionCreate,
    PermissionOut,
    RoleCreate,
    RoleOut,
    RoleUpdate,
)

router = APIRouter(prefix="/api", tags=["Роли и разрешения"])


def _validate_permission_ids(db: Session, permission_ids: list[int]) -> None:
    found = {p.id for p in db.query(Permission).filter(Permission.id.in_(set(permission_ids))).all()}
    missing = set(permission_ids) - found
    if missing:
        raise HTTPException(status_code=404, detail=f"Разрешения не найдены: {sorted(missing)}")


def _role_out(r: Role) -> RoleOut:
    return RoleOut(
        id=r.id,
        name=r.name,
        description=r.description,
        created_at=r.created_at,
        updated_at=r.updated_at,
        permissions=[PermissionOut.model_validate(rp.permission) for rp in r.role_permissions if rp.permission],
    )


@router.get("/permissions", response_model=list[PermissionOut])
def list_permissions(
    current_user: Employee = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return db.query(Permission).order_by(Permission.id.asc()).all()


@router.post("/permissions", response_model=PermissionOut, status_code=status.HTTP_201_CREATED)
def create_permission(
    data: PermissionCreate,
    request: Request,
    current_user: Employee = Depends(require_permission("manage_roles")),
    db: Session = Depends(get_db),
):
    if db.query(Permission).filter(Permission.name == data.name).first():
        raise HTTPException(status_code=400, detail="Разрешение с таким именем уже существует")
    p = Permission(**data.model_dump())
    db.add(p)
    db.commit()
    db.refresh(p)
    log_audit(db, employee_id=current_user.id, action="create", entity_type="permission", entity_id=p.id, new_data=data.model_dump(), request=request)
    return p


@router.get("/roles", response_model=list[RoleOut])
def list_roles(
    current_user: Employee = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    roles = (
        db.query(Role)
        .options(joinedload(Role.role_permissions).joinedload(RolePermission.permission))
        .order_by(Role.id.asc())
        .all()
    )
    return [_role_out(r) for r in roles]


@router.post("/roles", response_model=RoleOut, status_code=status.HTTP_201_CREATED)
def create_role(
    data: RoleCreate,
    request: Request,
    current_user: Employee = Depends(require_permission("manage_roles")),
    db: Session = Depends(get_db),
):
    if db.query(Role).filter(Role.name == data.name).first():
        raise HTTPException(status_code=400, detail="Роль уже существует")
    _validate_permission_ids(db, data.permission_ids)
    role = Role(name=data.name, description=data.description)
    db.add(role)
    db.flush()
    for pid in set(data.permission_ids):
        db.add(RolePermission(role_id=role.id, permission_id=pid))
    db.commit()
    role = (
        db.query(Role)
        .options(joinedload(Role.role_permissions).joinedload(RolePermission.permission))
        .filter(Role.id == role.id)
        .first()
    )
    log_audit(db, employee_id=current_user.id, action="create", entity_type="role", entity_id=role.id, new_data=data.model_dump(), request=request)
    return _role_out(role)


@router.put("/roles/{role_id}", response_model=RoleOut)
def update_role(
    role_id: int,
    data: RoleUpdate,
    request: Request,
    current_user: Employee = Depends(require_permission("manage_roles")),
    db: Session = Depends(get_db),
):
    role = db.query(Role).filter(Role.id == role_id).first()
    if not role:
        raise HTTPException(status_code=404, detail="Роль не найдена")
    if data.name is not None:
        role.name = data.name
    if data.description is not None:
        role.description = data.description
    if data.permission_ids is not None:
        _validate_permission_ids(db, data.permission_ids)
        db.query(RolePermission).filter(RolePermission.role_id == role_id).delete()
        for pid in set(data.permission_ids):
            db.add(RolePermission(role_id=role_id, permission_id=pid))
    db.commit()
    role = (
        db.query(Role)
        .options(joinedload(Role.role_permissions).joinedload(RolePermission.permission))
        .filter(Role.id == role_id)
        .first()
    )
    log_audit(db, employee_id=current_user.id, action="update", entity_type="role", entity_id=role.id, new_data=data.model_dump(exclude_unset=True), request=request)
    return _role_out(role)


@router.get("/employee-permissions", response_model=list[EmployeePermissionOut])
def list_employee_permissions(
    employee_id: int | None = None,
    current_user: Employee = Depends(require_permission("grant_permissions")),
    db: Session = Depends(get_db),
):
    q = db.query(EmployeePermission).options(joinedload(EmployeePermission.permission))
    if employee_id is not None:
        q = q.filter(EmployeePermission.employee_id == employee_id)
    items = q.order_by(EmployeePermission.granted_at.desc()).all()
    res = []
    for ep in items:
        out = EmployeePermissionOut.model_validate(ep)
        out.permission_name = ep.permission.name if ep.permission else None
        res.append(out)
    return res


@router.post("/employee-permissions", response_model=EmployeePermissionOut, status_code=status.HTTP_201_CREATED)
def grant_employee_permission(
    data: EmployeePermissionCreate,
    request: Request,
    current_user: Employee = Depends(require_permission("grant_permissions")),
    db: Session = Depends(get_db),
):
    if not db.query(Employee).filter(Employee.id == data.employee_id).first():
        raise HTTPException(status_code=404, detail="Сотрудник не найден")
    if not db.query(Permission).filter(Permission.id == data.permission_id).first():
        raise HTTPException(status_code=404, detail="Разрешение не найдено")
    ep = EmployeePermission(
        employee_id=data.employee_id,
        permission_id=data.permission_id,
        granted_by=current_user.id,
        expires_at=data.expires_at,
        is_active=True,
    )
    db.add(ep)
    db.commit()
    db.refresh(ep)
    ep = db.query(EmployeePermission).options(joinedload(EmployeePermission.permission)).filter(EmployeePermission.id == ep.id).first()
    log_audit(
        db,
        employee_id=current_user.id,
        action="grant_permission",
        entity_type="employee_permission",
        entity_id=ep.id,
        new_data={"employee_id": data.employee_id, "permission_id": data.permission_id, "expires_at": str(data.expires_at)},
        request=request,
    )
    out = EmployeePermissionOut.model_validate(ep)
    out.permission_name = ep.permission.name if ep.permission else None
    return out


@router.post("/employee-permissions/{ep_id}/revoke", response_model=EmployeePermissionOut)
def revoke_employee_permission(
    ep_id: int,
    request: Request,
    current_user: Employee = Depends(require_permission("grant_permissions")),
    db: Session = Depends(get_db),
):
    ep = db.query(EmployeePermission).options(joinedload(EmployeePermission.permission)).filter(EmployeePermission.id == ep_id).first()
    if not ep:
        raise HTTPException(status_code=404, detail="Запись разрешения не найдена")
    ep.is_active = False
    ep.revoked_by = current_user.id
    ep.revoked_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(ep)
    log_audit(
        db,
        employee_id=current_user.id,
        action="revoke_permission",
        entity_type="employee_permission",
        entity_id=ep.id,
        new_data={"is_active": False},
        request=request,
    )
    out = EmployeePermissionOut.model_validate(ep)
    out.permission_name = ep.permission.name if ep.permission else None
    return out
