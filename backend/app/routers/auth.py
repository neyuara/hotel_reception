from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session, joinedload
from app.audit import log_audit
from app.database import get_db
from app.dependencies import get_current_user, get_effective_permissions
from app.models import Employee
from app.schemas import LoginRequest, RoleShort, TokenResponse, UserProfile
from app.security import create_access_token, verify_password

router = APIRouter(prefix="/api/auth", tags=["Авторизация"])


def _build_profile(db: Session, emp: Employee) -> UserProfile:
    perms = get_effective_permissions(db, emp)
    return UserProfile(
        id=emp.id,
        login=emp.login,
        first_name=emp.first_name,
        last_name=emp.last_name,
        middle_name=emp.middle_name,
        email=emp.email,
        phone=emp.phone,
        role_id=emp.role_id,
        role=RoleShort.model_validate(emp.role) if emp.role else None,
        is_active=emp.is_active,
        permissions=perms,
    )


@router.post("/login", response_model=TokenResponse)
def login(data: LoginRequest, request: Request, db: Session = Depends(get_db)):
    emp = (
        db.query(Employee)
        .options(joinedload(Employee.role))
        .filter(Employee.login == data.login)
        .first()
    )
    if not emp or not verify_password(data.password, emp.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Неверный логин или пароль",
        )
    if not emp.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Учётная запись деактивирована",
        )
    token = create_access_token(emp.id, {"role": emp.role.name if emp.role else None})
    log_audit(
        db,
        employee_id=emp.id,
        action="login",
        entity_type="employee",
        entity_id=emp.id,
        new_data={"login": emp.login},
        request=request,
    )
    return TokenResponse(access_token=token, user=_build_profile(db, emp))


@router.get("/me", response_model=UserProfile)
def me(current_user: Employee = Depends(get_current_user), db: Session = Depends(get_db)):
    return _build_profile(db, current_user)


@router.post("/logout")
def logout(
    request: Request,
    current_user: Employee = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    log_audit(
        db,
        employee_id=current_user.id,
        action="logout",
        entity_type="employee",
        entity_id=current_user.id,
        request=request,
    )
    return {"message": "Выход выполнен успешно"}
