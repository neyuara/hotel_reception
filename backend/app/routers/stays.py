from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy.orm import Session, joinedload
from app.audit import log_audit
from app.database import get_db
from app.dependencies import require_permission
from app.models import Employee, Guest, Room, Stay
from app.schemas import StayCreate, StayOut, StayUpdate

router = APIRouter(prefix="/api/stays", tags=["Проживания"])


def _to_out(s: Stay) -> StayOut:
    out = StayOut.model_validate(s)
    out.guest_name = f"{s.guest.last_name} {s.guest.first_name}" if s.guest else None
    out.room_number = s.room.room_number if s.room else None
    return out


@router.get("", response_model=list[StayOut])
def list_stays(
    status_filter: str | None = Query(default=None, alias="status"),
    current_user: Employee = Depends(require_permission("view_stays")),
    db: Session = Depends(get_db),
):
    q = db.query(Stay).options(joinedload(Stay.guest), joinedload(Stay.room))
    if status_filter:
        q = q.filter(Stay.status == status_filter)
    stays = q.order_by(Stay.created_at.desc()).all()
    return [_to_out(s) for s in stays]


@router.post("", response_model=StayOut, status_code=status.HTTP_201_CREATED)
def create_stay(
    data: StayCreate,
    request: Request,
    current_user: Employee = Depends(require_permission("manage_stays")),
    db: Session = Depends(get_db),
):
    if not db.query(Guest).filter(Guest.id == data.guest_id).first():
        raise HTTPException(status_code=404, detail="Гость не найден")
    room = db.query(Room).filter(Room.id == data.room_id).first()
    if not room:
        raise HTTPException(status_code=404, detail="Номер не найден")

    stay = Stay(**data.model_dump())
    if stay.status == "checked_in":
        stay.actual_check_in = datetime.now(timezone.utc)
        room.status = "Occupied"
    db.add(stay)
    db.commit()
    db.refresh(stay)
    stay = db.query(Stay).options(joinedload(Stay.guest), joinedload(Stay.room)).filter(Stay.id == stay.id).first()
    log_audit(
        db,
        employee_id=current_user.id,
        action="create",
        entity_type="stay",
        entity_id=stay.id,
        new_data={"guest_id": stay.guest_id, "room_id": stay.room_id, "status": stay.status},
        request=request,
    )
    return _to_out(stay)


@router.put("/{stay_id}", response_model=StayOut)
def update_stay(
    stay_id: int,
    data: StayUpdate,
    request: Request,
    current_user: Employee = Depends(require_permission("manage_stays")),
    db: Session = Depends(get_db),
):
    stay = db.query(Stay).options(joinedload(Stay.guest), joinedload(Stay.room)).filter(Stay.id == stay_id).first()
    if not stay:
        raise HTTPException(status_code=404, detail="Проживание не найдено")
    old = {"status": stay.status, "room_id": stay.room_id}
    updates = data.model_dump(exclude_unset=True)
    for k, v in updates.items():
        setattr(stay, k, v)
    db.commit()
    db.refresh(stay)
    log_audit(
        db,
        employee_id=current_user.id,
        action="update",
        entity_type="stay",
        entity_id=stay.id,
        old_data=old,
        new_data={k: str(v) for k, v in updates.items()},
        request=request,
    )
    return _to_out(stay)


@router.post("/{stay_id}/check-in", response_model=StayOut)
def check_in(
    stay_id: int,
    request: Request,
    current_user: Employee = Depends(require_permission("manage_stays")),
    db: Session = Depends(get_db),
):
    stay = db.query(Stay).options(joinedload(Stay.guest), joinedload(Stay.room)).filter(Stay.id == stay_id).first()
    if not stay:
        raise HTTPException(status_code=404, detail="Проживание не найдено")
    old_status = stay.status
    stay.status = "checked_in"
    stay.actual_check_in = datetime.now(timezone.utc)
    if stay.room:
        stay.room.status = "Occupied"
    db.commit()
    db.refresh(stay)
    log_audit(
        db,
        employee_id=current_user.id,
        action="check_in",
        entity_type="stay",
        entity_id=stay.id,
        old_data={"status": old_status},
        new_data={"status": stay.status},
        request=request,
    )
    return _to_out(stay)


@router.post("/{stay_id}/check-out", response_model=StayOut)
def check_out(
    stay_id: int,
    request: Request,
    current_user: Employee = Depends(require_permission("manage_stays")),
    db: Session = Depends(get_db),
):
    stay = db.query(Stay).options(joinedload(Stay.guest), joinedload(Stay.room)).filter(Stay.id == stay_id).first()
    if not stay:
        raise HTTPException(status_code=404, detail="Проживание не найдено")
    old_status = stay.status
    stay.status = "checked_out"
    stay.actual_check_out = datetime.now(timezone.utc)
    if stay.room:
        stay.room.status = "Cleaning"
    db.commit()
    db.refresh(stay)
    log_audit(
        db,
        employee_id=current_user.id,
        action="check_out",
        entity_type="stay",
        entity_id=stay.id,
        old_data={"status": old_status},
        new_data={"status": stay.status},
        request=request,
    )
    return _to_out(stay)
