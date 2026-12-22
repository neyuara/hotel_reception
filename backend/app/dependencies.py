from datetime import datetime, timezone
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session, joinedload
from app.database import get_db
from app.models import Employee, EmployeePermission, Role, RolePermission
from app.security import decode_access_token

bearer_scheme = HTTPBearer(auto_error=False)


def get_effective_permissions(db: Session, employee: Employee) -> list[str]:
    perms: set[str] = set()

    # Role permissions
    role_perms = (
        db.query(RolePermission)
        .options(joinedload(RolePermission.permission))
        .filter(RolePermission.role_id == employee.role_id)
        .all()
    )
    for rp in role_perms:
        if rp.permission:
            perms.add(rp.permission.name)

    # Individual active & non-expired permissions
    now = datetime.now(timezone.utc)
    emp_perms = (
        db.query(EmployeePermission)
        .options(joinedload(EmployeePermission.permission))
        .filter(
            EmployeePermission.employee_id == employee.id,
            EmployeePermission.is_active == True,  # noqa: E712
            EmployeePermission.revoked_at.is_(None),
        )
        .all()
    )
    for ep in emp_perms:
        if ep.expires_at is not None:
            exp = ep.expires_at
            if exp.tzinfo is None:
                exp = exp.replace(tzinfo=timezone.utc)
            if exp < now:
                continue
        if ep.permission:
            perms.add(ep.permission.name)

    return sorted(perms)


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> Employee:
    if not credentials or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Требуется авторизация",
        )
    payload = decode_access_token(credentials.credentials)
    if not payload or "sub" not in payload:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Недействительный или просроченный токен",
        )
    employee = (
        db.query(Employee)
        .options(joinedload(Employee.role))
        .filter(Employee.id == int(payload["sub"]))
        .first()
    )
    if not employee or not employee.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Учётная запись не найдена или деактивирована",
        )
    return employee


def require_permission(permission_name: str):
    def dependency(
        current_user: Employee = Depends(get_current_user),
        db: Session = Depends(get_db),
    ) -> Employee:
        if current_user.role and current_user.role.name == "Administrator":
            return current_user
        perms = get_effective_permissions(db, current_user)
        if permission_name not in perms:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Недостаточно прав: требуется разрешение '{permission_name}'",
            )
        return current_user

    return dependency
