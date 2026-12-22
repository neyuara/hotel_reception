from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session, joinedload
from app.audit import log_audit
from app.database import get_db
from app.dependencies import require_permission
from app.models import Employee, EmployeeSkill, Role
from app.schemas import EmployeeCreate, EmployeeOut, EmployeeSkillOut, EmployeeUpdate
from app.security import hash_password

router = APIRouter(prefix="/api/employees", tags=["Сотрудники"])


def _emp_to_out(emp: Employee) -> EmployeeOut:
    skills = [
        EmployeeSkillOut(
            id=es.id,
            employee_id=es.employee_id,
            skill_id=es.skill_id,
            skill_name=es.skill.name if es.skill else None,
            proficiency_level=es.proficiency_level,
        )
        for es in (emp.employee_skills or [])
    ]
    return EmployeeOut(
        id=emp.id,
        login=emp.login,
        first_name=emp.first_name,
        last_name=emp.last_name,
        middle_name=emp.middle_name,
        email=emp.email,
        phone=emp.phone,
        role_id=emp.role_id,
        role_name=emp.role.name if emp.role else None,
        is_active=emp.is_active,
        created_at=emp.created_at,
        updated_at=emp.updated_at,
        skills=skills,
    )


@router.get("", response_model=list[EmployeeOut])
def list_employees(
    current_user: Employee = Depends(require_permission("view_employees")),
    db: Session = Depends(get_db),
):
    emps = (
        db.query(Employee)
        .options(
            joinedload(Employee.role),
            joinedload(Employee.employee_skills).joinedload(EmployeeSkill.skill),
        )
        .order_by(Employee.id.asc())
        .all()
    )
    return [_emp_to_out(e) for e in emps]


@router.post("", response_model=EmployeeOut, status_code=status.HTTP_201_CREATED)
def create_employee(
    data: EmployeeCreate,
    request: Request,
    current_user: Employee = Depends(require_permission("manage_employees")),
    db: Session = Depends(get_db),
):
    if db.query(Employee).filter(Employee.login == data.login).first():
        raise HTTPException(status_code=400, detail="Логин уже занят")
    if not db.query(Role).filter(Role.id == data.role_id).first():
        raise HTTPException(status_code=404, detail="Роль не найдена")

    emp = Employee(
        login=data.login,
        password_hash=hash_password(data.password),
        first_name=data.first_name,
        last_name=data.last_name,
        middle_name=data.middle_name,
        email=data.email,
        phone=data.phone,
        role_id=data.role_id,
        is_active=data.is_active,
    )
    db.add(emp)
    db.commit()
    db.refresh(emp)
    emp = (
        db.query(Employee)
        .options(joinedload(Employee.role), joinedload(Employee.employee_skills).joinedload(EmployeeSkill.skill))
        .filter(Employee.id == emp.id)
        .first()
    )
    log_audit(
        db,
        employee_id=current_user.id,
        action="create",
        entity_type="employee",
        entity_id=emp.id,
        new_data={"login": emp.login, "role_id": emp.role_id, "is_active": emp.is_active},
        request=request,
    )
    return _emp_to_out(emp)


@router.put("/{employee_id}", response_model=EmployeeOut)
def update_employee(
    employee_id: int,
    data: EmployeeUpdate,
    request: Request,
    current_user: Employee = Depends(require_permission("manage_employees")),
    db: Session = Depends(get_db),
):
    emp = (
        db.query(Employee)
        .options(joinedload(Employee.role), joinedload(Employee.employee_skills).joinedload(EmployeeSkill.skill))
        .filter(Employee.id == employee_id)
        .first()
    )
    if not emp:
        raise HTTPException(status_code=404, detail="Сотрудник не найден")

    old = {"role_id": emp.role_id, "is_active": emp.is_active, "first_name": emp.first_name, "last_name": emp.last_name}
    updates = data.model_dump(exclude_unset=True)
    if "password" in updates:
        pwd = updates.pop("password")
        if pwd:
            emp.password_hash = hash_password(pwd)
    for k, v in updates.items():
        setattr(emp, k, v)
    db.commit()
    db.refresh(emp)
    log_audit(
        db,
        employee_id=current_user.id,
        action="update",
        entity_type="employee",
        entity_id=emp.id,
        old_data=old,
        new_data=updates,
        request=request,
    )
    return _emp_to_out(emp)
