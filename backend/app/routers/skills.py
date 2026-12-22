from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session, joinedload
from app.audit import log_audit
from app.database import get_db
from app.dependencies import require_permission
from app.models import Employee, EmployeeSkill, Skill
from app.schemas import EmployeeSkillCreate, EmployeeSkillOut, SkillCreate, SkillOut, SkillUpdate

router = APIRouter(prefix="/api/skills", tags=["Навыки"])


@router.get("", response_model=list[SkillOut])
def list_skills(
    current_user: Employee = Depends(require_permission("view_skills")),
    db: Session = Depends(get_db),
):
    return db.query(Skill).order_by(Skill.name.asc()).all()


@router.post("", response_model=SkillOut, status_code=status.HTTP_201_CREATED)
def create_skill(
    data: SkillCreate,
    request: Request,
    current_user: Employee = Depends(require_permission("manage_skills")),
    db: Session = Depends(get_db),
):
    if db.query(Skill).filter(Skill.name == data.name).first():
        raise HTTPException(status_code=400, detail="Такой навык уже существует")
    skill = Skill(**data.model_dump())
    db.add(skill)
    db.commit()
    db.refresh(skill)
    log_audit(db, employee_id=current_user.id, action="create", entity_type="skill", entity_id=skill.id, new_data=data.model_dump(), request=request)
    return skill


@router.put("/{skill_id}", response_model=SkillOut)
def update_skill(
    skill_id: int,
    data: SkillUpdate,
    request: Request,
    current_user: Employee = Depends(require_permission("manage_skills")),
    db: Session = Depends(get_db),
):
    skill = db.query(Skill).filter(Skill.id == skill_id).first()
    if not skill:
        raise HTTPException(status_code=404, detail="Навык не найден")
    updates = data.model_dump(exclude_unset=True)
    for k, v in updates.items():
        setattr(skill, k, v)
    db.commit()
    db.refresh(skill)
    log_audit(db, employee_id=current_user.id, action="update", entity_type="skill", entity_id=skill.id, new_data=updates, request=request)
    return skill


@router.delete("/{skill_id}")
def delete_skill(
    skill_id: int,
    request: Request,
    current_user: Employee = Depends(require_permission("manage_skills")),
    db: Session = Depends(get_db),
):
    skill = db.query(Skill).filter(Skill.id == skill_id).first()
    if not skill:
        raise HTTPException(status_code=404, detail="Навык не найден")
    db.delete(skill)
    db.commit()
    log_audit(db, employee_id=current_user.id, action="delete", entity_type="skill", entity_id=skill_id, request=request)
    return {"message": "Навык удалён"}


@router.post("/assign", response_model=EmployeeSkillOut, status_code=status.HTTP_201_CREATED)
def assign_skill(
    data: EmployeeSkillCreate,
    request: Request,
    current_user: Employee = Depends(require_permission("manage_skills")),
    db: Session = Depends(get_db),
):
    if not db.query(Employee).filter(Employee.id == data.employee_id).first():
        raise HTTPException(status_code=404, detail="Сотрудник не найден")
    if not db.query(Skill).filter(Skill.id == data.skill_id).first():
        raise HTTPException(status_code=404, detail="Навык не найден")
    existing = (
        db.query(EmployeeSkill)
        .filter(EmployeeSkill.employee_id == data.employee_id, EmployeeSkill.skill_id == data.skill_id)
        .first()
    )
    if existing:
        existing.proficiency_level = data.proficiency_level
        db.commit()
        db.refresh(existing)
        es = existing
    else:
        es = EmployeeSkill(**data.model_dump())
        db.add(es)
        db.commit()
        db.refresh(es)
    es = db.query(EmployeeSkill).options(joinedload(EmployeeSkill.skill)).filter(EmployeeSkill.id == es.id).first()
    log_audit(db, employee_id=current_user.id, action="assign_skill", entity_type="employee_skill", entity_id=es.id, new_data=data.model_dump(), request=request)
    return EmployeeSkillOut(
        id=es.id,
        employee_id=es.employee_id,
        skill_id=es.skill_id,
        skill_name=es.skill.name if es.skill else None,
        proficiency_level=es.proficiency_level,
    )


@router.delete("/assign/{es_id}")
def remove_employee_skill(
    es_id: int,
    request: Request,
    current_user: Employee = Depends(require_permission("manage_skills")),
    db: Session = Depends(get_db),
):
    es = db.query(EmployeeSkill).filter(EmployeeSkill.id == es_id).first()
    if not es:
        raise HTTPException(status_code=404, detail="Связь навыка с сотрудником не найдена")
    db.delete(es)
    db.commit()
    log_audit(db, employee_id=current_user.id, action="remove_skill", entity_type="employee_skill", entity_id=es_id, request=request)
    return {"message": "Навык снят с сотрудника"}
