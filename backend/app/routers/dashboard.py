from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session, joinedload
from app.database import get_db
from app.dependencies import require_permission
from app.models import AuditLog, Employee, Room, Shift, ShiftSwapRequest, Stay, TemporaryAccessRequest

router = APIRouter(prefix="/api/dashboard", tags=["Панель управления"])


@router.get("")
def get_dashboard(
    current_user: Employee = Depends(require_permission("view_dashboard")),
    db: Session = Depends(get_db),
):
    rooms = db.query(Room).all()
    room_stats = {
        "total": len(rooms),
        "free": sum(1 for r in rooms if r.status == "Free"),
        "occupied": sum(1 for r in rooms if r.status == "Occupied"),
        "cleaning": sum(1 for r in rooms if r.status == "Cleaning"),
        "maintenance": sum(1 for r in rooms if r.status == "Maintenance"),
    }

    now = datetime.now(timezone.utc)
    next_48h = now + timedelta(hours=48)

    active_stays = (
        db.query(Stay)
        .options(joinedload(Stay.guest), joinedload(Stay.room))
        .filter(Stay.status == "checked_in")
        .all()
    )
    upcoming_checkins = (
        db.query(Stay)
        .options(joinedload(Stay.guest), joinedload(Stay.room))
        .filter(Stay.status == "planned", Stay.check_in >= now - timedelta(hours=12), Stay.check_in <= next_48h)
        .order_by(Stay.check_in.asc())
        .limit(10)
        .all()
    )
    upcoming_checkouts = (
        db.query(Stay)
        .options(joinedload(Stay.guest), joinedload(Stay.room))
        .filter(Stay.status == "checked_in", Stay.check_out <= next_48h)
        .order_by(Stay.check_out.asc())
        .limit(10)
        .all()
    )
    active_shifts = (
        db.query(Shift)
        .options(joinedload(Shift.employee))
        .filter(Shift.status.in_(["active", "scheduled"]))
        .order_by(Shift.start_at.asc())
        .limit(6)
        .all()
    )
    pending_swaps = db.query(ShiftSwapRequest).filter(ShiftSwapRequest.status == "pending").count()
    pending_access = db.query(TemporaryAccessRequest).filter(TemporaryAccessRequest.status == "pending").count()

    recent_logs = (
        db.query(AuditLog)
        .options(joinedload(AuditLog.employee))
        .order_by(AuditLog.created_at.desc())
        .limit(8)
        .all()
    )

    def fmt_stay(s: Stay):
        return {
            "id": s.id,
            "guest_name": f"{s.guest.last_name} {s.guest.first_name}" if s.guest else "—",
            "room_number": s.room.room_number if s.room else "—",
            "check_in": s.check_in,
            "check_out": s.check_out,
            "status": s.status,
        }

    return {
        "rooms": room_stats,
        "active_stays_count": len(active_stays),
        "pending_notifications": {
            "shift_swaps": pending_swaps,
            "temp_access": pending_access,
            "total": pending_swaps + pending_access,
        },
        "upcoming_checkins": [fmt_stay(s) for s in upcoming_checkins],
        "upcoming_checkouts": [fmt_stay(s) for s in upcoming_checkouts],
        "shifts": [
            {
                "id": sh.id,
                "employee_name": f"{sh.employee.last_name} {sh.employee.first_name}" if sh.employee else "—",
                "start_at": sh.start_at,
                "end_at": sh.end_at,
                "status": sh.status,
            }
            for sh in active_shifts
        ],
        "recent_actions": [
            {
                "id": log.id,
                "employee_name": f"{log.employee.last_name} {log.employee.first_name}" if log.employee else "Система",
                "action": log.action,
                "entity_type": log.entity_type,
                "entity_id": log.entity_id,
                "created_at": log.created_at,
            }
            for log in recent_logs
        ],
    }
