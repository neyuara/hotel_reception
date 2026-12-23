from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session, joinedload
from datetime import date, datetime, timedelta, timezone
from app.audit import log_audit
from app.database import get_db
from app.dependencies import require_permission
from app.models import Employee, Shift
from app.schemas import ShiftCreate, ShiftGenerateOut, ShiftGenerateRequest, ShiftOut, ShiftUpdate

router = APIRouter(prefix="/api/shifts", tags=["Рабочие смены"])


def _shift_out(sh: Shift) -> ShiftOut:
    out = ShiftOut.model_validate(sh)
    out.employee_name = f"{sh.employee.last_name} {sh.employee.first_name}" if sh.employee else None
    return out


@router.post("/generate", response_model=ShiftGenerateOut)
def generate_shifts(
    data: ShiftGenerateRequest,
    request: Request,
    current_user: Employee = Depends(require_permission("manage_shifts")),
    db: Session = Depends(get_db),
):
    start_date = data.start_date or data.start_at.date()
    if data.end_date < start_date:
        raise HTTPException(status_code=400, detail="Дата окончания должна быть не раньше даты начала")
    days = (data.end_date - start_date).days + 1
    if days > 60:
        raise HTTPException(status_code=400, detail="Можно сгенерировать график не более чем на 60 дней")
    if not (1 <= data.duration_hours <= 24):
        raise HTTPException(status_code=400, detail="Длительность смены должна быть от 1 до 24 часов")
    emp_ids = set(data.employee_ids)
    if not emp_ids:
        raise HTTPException(status_code=400, detail="Выберите хотя бы одного сотрудника")
    found = {e.id for e in db.query(Employee).filter(Employee.id.in_(emp_ids)).all()}
    if found != emp_ids:
        raise HTTPException(status_code=404, detail=f"Сотрудники не найдены: {sorted(emp_ids - found)}")

    existing = db.query(Shift).filter(Shift.employee_id.in_(emp_ids)).all()
    created = 0
    skipped = 0
    for offset in range(days):
        day = start_date + timedelta(days=offset)
        if data.skip_weekends and day.weekday() >= 5:
            skipped += len(emp_ids)
            continue
        start = data.start_at + timedelta(days=offset)
        end = start + timedelta(hours=data.duration_hours)
        for emp_id in emp_ids:
            if not data.overwrite:
                busy = any(
                    s.employee_id == emp_id
                    and s.start_at < end
                    and s.end_at > start
                    and s.status != "cancelled"
                    for s in existing
                )
                if busy:
                    skipped += 1
                    continue
            sh = Shift(employee_id=emp_id, start_at=start, end_at=end, status="scheduled")
            db.add(sh)
            existing.append(sh)
            created += 1
    db.commit()
    log_audit(
        db,
        employee_id=current_user.id,
        action="generate_shifts",
        entity_type="shift",
        entity_id=None,
        new_data={
            "from": str(start_date),
            "to": str(data.end_date),
            "employees": sorted(emp_ids),
            "duration_hours": data.duration_hours,
            "created": created,
            "skipped": skipped,
        },
        request=request,
    )
    return ShiftGenerateOut(created=created, skipped=skipped, from_date=start_date, to_date=data.end_date)


@router.get("", response_model=list[ShiftOut])
def list_shifts(
    employee_id: int | None = None,
    current_user: Employee = Depends(require_permission("view_shifts")),
    db: Session = Depends(get_db),
):
    q = db.query(Shift).options(joinedload(Shift.employee))
    if employee_id is not None:
        q = q.filter(Shift.employee_id == employee_id)
    shifts = q.order_by(Shift.start_at.asc()).all()
    return [_shift_out(s) for s in shifts]


@router.post("", response_model=ShiftOut, status_code=status.HTTP_201_CREATED)
def create_shift(
    data: ShiftCreate,
    request: Request,
    current_user: Employee = Depends(require_permission("manage_shifts")),
    db: Session = Depends(get_db),
):
    if data.end_at <= data.start_at:
        raise HTTPException(status_code=400, detail="Время окончания смены должно быть позже начала")
    if not db.query(Employee).filter(Employee.id == data.employee_id).first():
        raise HTTPException(status_code=404, detail="Сотрудник не найден")
    sh = Shift(**data.model_dump())
    db.add(sh)
    db.commit()
    sh = db.query(Shift).options(joinedload(Shift.employee)).filter(Shift.id == sh.id).first()
    log_audit(db, employee_id=current_user.id, action="create", entity_type="shift", entity_id=sh.id, new_data={"employee_id": sh.employee_id, "start_at": str(sh.start_at)}, request=request)
    return _shift_out(sh)


@router.put("/{shift_id}", response_model=ShiftOut)
def update_shift(
    shift_id: int,
    data: ShiftUpdate,
    request: Request,
    current_user: Employee = Depends(require_permission("manage_shifts")),
    db: Session = Depends(get_db),
):
    sh = db.query(Shift).options(joinedload(Shift.employee)).filter(Shift.id == shift_id).first()
    if not sh:
        raise HTTPException(status_code=404, detail="Смена не найдена")
    updates = data.model_dump(exclude_unset=True)
    if "employee_id" in updates and not db.query(Employee).filter(Employee.id == updates["employee_id"]).first():
        raise HTTPException(status_code=404, detail="Сотрудник не найден")
    new_start = updates.get("start_at", sh.start_at)
    new_end = updates.get("end_at", sh.end_at)
    if new_end <= new_start:
        raise HTTPException(status_code=400, detail="Время окончания смены должно быть позже начала")
    for k, v in updates.items():
        setattr(sh, k, v)
    db.commit()
    db.refresh(sh)
    log_audit(db, employee_id=current_user.id, action="update", entity_type="shift", entity_id=sh.id, new_data={k: str(v) for k, v in updates.items()}, request=request)
    return _shift_out(sh)


@router.delete("/{shift_id}")
def delete_shift(
    shift_id: int,
    request: Request,
    current_user: Employee = Depends(require_permission("manage_shifts")),
    db: Session = Depends(get_db),
):
    sh = db.query(Shift).filter(Shift.id == shift_id).first()
    if not sh:
        raise HTTPException(status_code=404, detail="Смена не найдена")
    db.delete(sh)
    db.commit()
    log_audit(db, employee_id=current_user.id, action="delete", entity_type="shift", entity_id=shift_id, request=request)
    return {"message": "Смена удалена"}
