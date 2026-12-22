from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy.orm import Session, joinedload
from datetime import datetime, timezone

from app.audit import log_audit
from app.database import get_db
from app.dependencies import require_permission
from app.models import Employee, Guest, Room, Stay
from app.schemas import StayCreate, StayOut, StayUpdate

router = APIRouter(prefix="/api/stays", tags=["Проживания"])

ALLOWED_STATUSES = {"planned", "checked_in", "checked_out", "cancelled"}


def _to_out(s: Stay) -> StayOut:
    out = StayOut.model_validate(s)
    out.guest_name = f"{s.guest.last_name} {s.guest.first_name}" if s.guest else None
    out.room_number = s.room.room_number if s.room else None
    return out


def _get_stay(db: Session, stay_id: int) -> Stay | None:
    return (
        db.query(Stay)
        .options(joinedload(Stay.guest), joinedload(Stay.room))
        .filter(Stay.id == stay_id)
        .first()
    )


def _has_other_active_stay(db: Session, room_id: int, exclude_stay_id: int | None = None) -> bool:
    q = db.query(Stay).filter(Stay.room_id == room_id, Stay.status == "checked_in")
    if exclude_stay_id is not None:
        q = q.filter(Stay.id != exclude_stay_id)
    return db.query(q.exists()).scalar()


@router.get("", response_model=list[StayOut])
def list_stays(
    status_filter: str | None = Query(default=None, alias="status"),
    guest_id: int | None = Query(default=None),
    room_id: int | None = Query(default=None),
    current_user: Employee = Depends(require_permission("view_stays")),
    db: Session = Depends(get_db),
):
    q = db.query(Stay).options(joinedload(Stay.guest), joinedload(Stay.room))
    if status_filter:
        q = q.filter(Stay.status == status_filter)
    if guest_id is not None:
        q = q.filter(Stay.guest_id == guest_id)
    if room_id is not None:
        q = q.filter(Stay.room_id == room_id)
    stays = q.order_by(Stay.check_in.desc()).all()
    return [_to_out(s) for s in stays]


@router.post("", response_model=StayOut, status_code=status.HTTP_201_CREATED)
def create_stay(
    data: StayCreate,
    request: Request,
    current_user: Employee = Depends(require_permission("manage_stays")),
    db: Session = Depends(get_db),
):
    if data.status not in ALLOWED_STATUSES:
        raise HTTPException(status_code=400, detail="Недопустимый статус проживания")
    if data.check_out <= data.check_in:
        raise HTTPException(status_code=400, detail="Дата выезда должна быть позже даты заезда")
    if not db.query(Guest).filter(Guest.id == data.guest_id).first():
        raise HTTPException(status_code=404, detail="Гость не найден")
    room = db.query(Room).filter(Room.id == data.room_id).first()
    if not room:
        raise HTTPException(status_code=404, detail="Номер не найден")

    if data.status == "checked_in":
        # prevent two active stays in same room
        if _has_other_active_stay(db, room.id):
            raise HTTPException(status_code=400, detail="В номере уже есть активное проживание (checked_in)")

    stay = Stay(**data.model_dump())
    if stay.status == "checked_in":
        stay.actual_check_in = stay.actual_check_in or datetime.now(timezone.utc)
        room.status = "Occupied"
    elif stay.status == "checked_out":
        stay.actual_check_out = stay.actual_check_out or datetime.now(timezone.utc)
        if not _has_other_active_stay(db, room.id):
            room.status = "Cleaning"
    db.add(stay)
    db.commit()
    stay = _get_stay(db, stay.id)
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
    stay = _get_stay(db, stay_id)
    if not stay:
        raise HTTPException(status_code=404, detail="Проживание не найдено")

    old = {"status": stay.status, "room_id": stay.room_id, "guest_id": stay.guest_id}
    updates = data.model_dump(exclude_unset=True)

    if "status" in updates and updates["status"] not in ALLOWED_STATUSES:
        raise HTTPException(status_code=400, detail="Недопустимый статус проживания")

    new_guest_id = updates.get("guest_id", stay.guest_id)
    new_room_id = updates.get("room_id", stay.room_id)
    if not db.query(Guest).filter(Guest.id == new_guest_id).first():
        raise HTTPException(status_code=404, detail="Гость не найден")
    new_room = db.query(Room).filter(Room.id == new_room_id).first()
    if not new_room:
        raise HTTPException(status_code=404, detail="Номер не найден")

    new_check_in = updates.get("check_in", stay.check_in)
    new_check_out = updates.get("check_out", stay.check_out)
    if new_check_out <= new_check_in:
        raise HTTPException(status_code=400, detail="Дата выезда должна быть позже даты заезда")

    new_status = updates.get("status", stay.status)
    if new_status == "checked_in" and _has_other_active_stay(db, new_room_id, exclude_stay_id=stay.id):
        raise HTTPException(status_code=400, detail="В номере уже есть активное проживание (checked_in)")

    old_room = stay.room
    for k, v in updates.items():
        setattr(stay, k, v)

    # sync timestamps
    if stay.status == "checked_in" and not stay.actual_check_in:
        stay.actual_check_in = datetime.now(timezone.utc)
    if stay.status == "checked_out" and not stay.actual_check_out:
        stay.actual_check_out = datetime.now(timezone.utc)

    # sync room statuses
    if old_room and old_room.id != stay.room_id:
        # old room may become free if no other active stay
        if not _has_other_active_stay(db, old_room.id, exclude_stay_id=stay.id):
            # don't override maintenance/cleaning blindly except occupied case
            if old_room.status == "Occupied":
                old_room.status = "Free"
    if stay.status == "checked_in":
        new_room.status = "Occupied"
    elif stay.status == "checked_out":
        if not _has_other_active_stay(db, new_room.id, exclude_stay_id=stay.id):
            new_room.status = "Cleaning"
    elif stay.status in {"planned", "cancelled"}:
        # if this stay was occupying room, free it when no other active stays
        if new_room.status == "Occupied" and not _has_other_active_stay(db, new_room.id, exclude_stay_id=stay.id):
            new_room.status = "Free"

    db.commit()
    stay = _get_stay(db, stay_id)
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
    stay = _get_stay(db, stay_id)
    if not stay:
        raise HTTPException(status_code=404, detail="Проживание не найдено")
    if stay.status == "checked_out":
        raise HTTPException(status_code=400, detail="Нельзя заселить проживание со статусом checked_out")
    if stay.status == "cancelled":
        raise HTTPException(status_code=400, detail="Нельзя заселить отменённое проживание")
    if _has_other_active_stay(db, stay.room_id, exclude_stay_id=stay.id):
        raise HTTPException(status_code=400, detail="В номере уже есть активное проживание (checked_in)")

    old_status = stay.status
    stay.status = "checked_in"
    stay.actual_check_in = stay.actual_check_in or datetime.now(timezone.utc)
    if stay.room:
        stay.room.status = "Occupied"
    db.commit()
    stay = _get_stay(db, stay_id)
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
    stay = _get_stay(db, stay_id)
    if not stay:
        raise HTTPException(status_code=404, detail="Проживание не найдено")
    if stay.status == "cancelled":
        raise HTTPException(status_code=400, detail="Нельзя выселить отменённое проживание")
    old_status = stay.status
    stay.status = "checked_out"
    stay.actual_check_out = stay.actual_check_out or datetime.now(timezone.utc)
    if stay.room and not _has_other_active_stay(db, stay.room_id, exclude_stay_id=stay.id):
        stay.room.status = "Cleaning"
    db.commit()
    stay = _get_stay(db, stay_id)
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


@router.post("/{stay_id}/cancel", response_model=StayOut)
def cancel_stay(
    stay_id: int,
    request: Request,
    current_user: Employee = Depends(require_permission("manage_stays")),
    db: Session = Depends(get_db),
):
    stay = _get_stay(db, stay_id)
    if not stay:
        raise HTTPException(status_code=404, detail="Проживание не найдено")
    if stay.status == "checked_out":
        raise HTTPException(status_code=400, detail="Нельзя отменить уже завершённое проживание")
    old_status = stay.status
    stay.status = "cancelled"
    if stay.room and stay.room.status == "Occupied" and not _has_other_active_stay(db, stay.room_id, exclude_stay_id=stay.id):
        stay.room.status = "Free"
    db.commit()
    stay = _get_stay(db, stay_id)
    log_audit(db, employee_id=current_user.id, action="cancel", entity_type="stay", entity_id=stay.id,
              old_data={"status": old_status}, new_data={"status": "cancelled"}, request=request)
    return _to_out(stay)


@router.delete("/{stay_id}")
def delete_stay(
    stay_id: int,
    request: Request,
    current_user: Employee = Depends(require_permission("manage_stays")),
    db: Session = Depends(get_db),
):
    stay = _get_stay(db, stay_id)
    if not stay:
        raise HTTPException(status_code=404, detail="Проживание не найдено")
    old = {"guest_id": stay.guest_id, "room_id": stay.room_id, "status": stay.status}
    room = stay.room
    db.delete(stay)
    db.flush()
    # if deleted stay was active, free room if no other active stays
    if room and room.status == "Occupied" and not _has_other_active_stay(db, room.id, exclude_stay_id=None):
        room.status = "Free"
    db.commit()
    log_audit(db, employee_id=current_user.id, action="delete", entity_type="stay", entity_id=stay_id,
              old_data=old, request=request)
    return {"message": "Проживание удалено"}
