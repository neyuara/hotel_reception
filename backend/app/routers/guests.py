from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy import or_
from sqlalchemy.orm import Session, joinedload
from app.audit import log_audit
from app.database import get_db
from app.dependencies import get_effective_permissions, require_permission
from app.models import Employee, Guest, Stay
from app.schemas import GuestCreate, GuestOut, GuestUpdate, StayOut

router = APIRouter(prefix="/api/guests", tags=["Гости"])


def _mask_guest(guest: Guest, can_view_details: bool) -> GuestOut:
    data = GuestOut.model_validate(guest)
    if not can_view_details:
        data.document_type = "***" if data.document_type else None
        data.document_number = "Скрыто (нет прав)" if data.document_number else None
        if data.phone:
            data.phone = data.phone[:4] + " *** ** **"
    return data


def _has_details_perm(db: Session, user: Employee) -> bool:
    if user.role and user.role.name == "Administrator":
        return True
    return "view_guest_details" in get_effective_permissions(db, user)


@router.get("", response_model=list[GuestOut])
def list_guests(
    search: str | None = Query(default=None),
    current_user: Employee = Depends(require_permission("view_guests")),
    db: Session = Depends(get_db),
):
    q = db.query(Guest)
    if search:
        like = f"%{search.strip()}%"
        q = q.filter(
            or_(
                Guest.first_name.ilike(like),
                Guest.last_name.ilike(like),
                Guest.phone.ilike(like),
                Guest.email.ilike(like),
            )
        )
    guests = q.order_by(Guest.created_at.desc()).all()
    can_view = _has_details_perm(db, current_user)
    return [_mask_guest(g, can_view) for g in guests]


@router.get("/{guest_id}", response_model=GuestOut)
def get_guest(
    guest_id: int,
    current_user: Employee = Depends(require_permission("view_guests")),
    db: Session = Depends(get_db),
):
    guest = db.query(Guest).filter(Guest.id == guest_id).first()
    if not guest:
        raise HTTPException(status_code=404, detail="Гость не найден")
    return _mask_guest(guest, _has_details_perm(db, current_user))


@router.get("/{guest_id}/stays", response_model=list[StayOut])
def get_guest_stays(
    guest_id: int,
    current_user: Employee = Depends(require_permission("view_guests")),
    db: Session = Depends(get_db),
):
    stays = (
        db.query(Stay)
        .options(joinedload(Stay.room), joinedload(Stay.guest))
        .filter(Stay.guest_id == guest_id)
        .order_by(Stay.check_in.desc())
        .all()
    )
    res = []
    for s in stays:
        item = StayOut.model_validate(s)
        item.guest_name = f"{s.guest.last_name} {s.guest.first_name}" if s.guest else None
        item.room_number = s.room.room_number if s.room else None
        res.append(item)
    return res


@router.post("", response_model=GuestOut, status_code=status.HTTP_201_CREATED)
def create_guest(
    data: GuestCreate,
    request: Request,
    current_user: Employee = Depends(require_permission("manage_guests")),
    db: Session = Depends(get_db),
):
    guest = Guest(**data.model_dump())
    db.add(guest)
    db.commit()
    db.refresh(guest)
    log_audit(
        db,
        employee_id=current_user.id,
        action="create",
        entity_type="guest",
        entity_id=guest.id,
        new_data=data.model_dump(),
        request=request,
    )
    return _mask_guest(guest, _has_details_perm(db, current_user))


@router.put("/{guest_id}", response_model=GuestOut)
def update_guest(
    guest_id: int,
    data: GuestUpdate,
    request: Request,
    current_user: Employee = Depends(require_permission("manage_guests")),
    db: Session = Depends(get_db),
):
    guest = db.query(Guest).filter(Guest.id == guest_id).first()
    if not guest:
        raise HTTPException(status_code=404, detail="Гость не найден")
    old = {"first_name": guest.first_name, "last_name": guest.last_name, "phone": guest.phone, "email": guest.email}
    updates = data.model_dump(exclude_unset=True)
    for k, v in updates.items():
        setattr(guest, k, v)
    db.commit()
    db.refresh(guest)
    log_audit(
        db,
        employee_id=current_user.id,
        action="update",
        entity_type="guest",
        entity_id=guest.id,
        old_data=old,
        new_data=updates,
        request=request,
    )
    return _mask_guest(guest, _has_details_perm(db, current_user))


@router.delete("/{guest_id}")
def delete_guest(
    guest_id: int,
    request: Request,
    current_user: Employee = Depends(require_permission("manage_guests")),
    db: Session = Depends(get_db),
):
    guest = db.query(Guest).filter(Guest.id == guest_id).first()
    if not guest:
        raise HTTPException(status_code=404, detail="Гость не найден")
    old = {"first_name": guest.first_name, "last_name": guest.last_name}
    db.delete(guest)
    db.commit()
    log_audit(
        db,
        employee_id=current_user.id,
        action="delete",
        entity_type="guest",
        entity_id=guest_id,
        old_data=old,
        request=request,
    )
    return {"message": "Гость удалён"}
