from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy.orm import Session, joinedload
from app.audit import log_audit
from app.database import get_db
from app.dependencies import require_permission
from app.models import Employee, Room, Stay
from app.schemas import RoomCreate, RoomOut, RoomUpdate

router = APIRouter(prefix="/api/rooms", tags=["Номера"])

VALID_ROOM_STATUSES = {"Free", "Occupied", "Cleaning", "Maintenance"}


@router.get("", response_model=list[RoomOut])
def list_rooms(
    status_filter: str | None = Query(default=None, alias="status"),
    current_user: Employee = Depends(require_permission("view_rooms")),
    db: Session = Depends(get_db),
):
    q = db.query(Room)
    if status_filter:
        q = q.filter(Room.status == status_filter)
    rooms = q.order_by(Room.room_number.asc()).all()

    active_stays = (
        db.query(Stay)
        .options(joinedload(Stay.guest))
        .filter(Stay.status == "checked_in")
        .all()
    )
    room_guest_map = {
        s.room_id: f"{s.guest.last_name} {s.guest.first_name}"
        for s in active_stays
        if s.guest
    }

    result = []
    for r in rooms:
        out = RoomOut.model_validate(r)
        out.current_guest = room_guest_map.get(r.id)
        result.append(out)
    return result


@router.post("", response_model=RoomOut, status_code=status.HTTP_201_CREATED)
def create_room(
    data: RoomCreate,
    request: Request,
    current_user: Employee = Depends(require_permission("manage_rooms")),
    db: Session = Depends(get_db),
):
    if data.status not in VALID_ROOM_STATUSES:
        raise HTTPException(status_code=400, detail=f"Допустимые статусы: {', '.join(VALID_ROOM_STATUSES)}")
    if db.query(Room).filter(Room.room_number == data.room_number).first():
        raise HTTPException(status_code=400, detail="Номер с таким обозначением уже существует")
    room = Room(**data.model_dump())
    db.add(room)
    db.commit()
    db.refresh(room)
    log_audit(
        db,
        employee_id=current_user.id,
        action="create",
        entity_type="room",
        entity_id=room.id,
        new_data=data.model_dump(),
        request=request,
    )
    return RoomOut.model_validate(room)


@router.put("/{room_id}", response_model=RoomOut)
def update_room(
    room_id: int,
    data: RoomUpdate,
    request: Request,
    current_user: Employee = Depends(require_permission("manage_rooms")),
    db: Session = Depends(get_db),
):
    room = db.query(Room).filter(Room.id == room_id).first()
    if not room:
        raise HTTPException(status_code=404, detail="Номер не найден")
    updates = data.model_dump(exclude_unset=True)
    if "status" in updates and updates["status"] not in VALID_ROOM_STATUSES:
        raise HTTPException(status_code=400, detail=f"Допустимые статусы: {', '.join(VALID_ROOM_STATUSES)}")
    if "room_number" in updates and updates["room_number"] != room.room_number:
        if db.query(Room).filter(Room.room_number == updates["room_number"]).first():
            raise HTTPException(status_code=400, detail="Номер с таким обозначением уже существует")
    old = {"room_number": room.room_number, "room_type": room.room_type, "capacity": room.capacity, "status": room.status}
    for k, v in updates.items():
        setattr(room, k, v)
    db.commit()
    db.refresh(room)
    log_audit(
        db,
        employee_id=current_user.id,
        action="update",
        entity_type="room",
        entity_id=room.id,
        old_data=old,
        new_data=updates,
        request=request,
    )
    return RoomOut.model_validate(room)


@router.delete("/{room_id}")
def delete_room(
    room_id: int,
    request: Request,
    current_user: Employee = Depends(require_permission("manage_rooms")),
    db: Session = Depends(get_db),
):
    room = db.query(Room).filter(Room.id == room_id).first()
    if not room:
        raise HTTPException(status_code=404, detail="Номер не найден")
    if db.query(Stay).filter(Stay.room_id == room_id).first():
        raise HTTPException(
            status_code=400,
            detail="Нельзя удалить номер: с ним связаны проживания. Сначала удалите или перенесите их.",
        )
    old = {"room_number": room.room_number}
    db.delete(room)
    db.commit()
    log_audit(
        db,
        employee_id=current_user.id,
        action="delete",
        entity_type="room",
        entity_id=room_id,
        old_data=old,
        request=request,
    )
    return {"message": "Номер удалён"}
