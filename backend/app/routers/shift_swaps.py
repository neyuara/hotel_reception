from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session, joinedload
from app.audit import log_audit
from app.database import get_db
from app.dependencies import get_current_user, get_effective_permissions
from app.models import Employee, Shift, ShiftSwapRequest
from app.schemas import ShiftSwapCreate, ShiftSwapOut

router = APIRouter(prefix="/api/shift-swaps", tags=["Обмен сменами"])


def _swap_out(r: ShiftSwapRequest) -> ShiftSwapOut:
    out = ShiftSwapOut.model_validate(r)
    out.requester_name = f"{r.requester.last_name} {r.requester.first_name}" if r.requester else None
    out.target_employee_name = f"{r.target_employee.last_name} {r.target_employee.first_name}" if r.target_employee else None
    return out


@router.get("", response_model=list[ShiftSwapOut])
def list_shift_swaps(
    current_user: Employee = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    perms = get_effective_permissions(db, current_user)
    is_manager = (current_user.role and current_user.role.name == "Administrator") or ("manage_shift_swaps" in perms)
    q = db.query(ShiftSwapRequest).options(
        joinedload(ShiftSwapRequest.requester),
        joinedload(ShiftSwapRequest.target_employee),
    )
    if not is_manager:
        q = q.filter(
            (ShiftSwapRequest.requester_id == current_user.id)
            | (ShiftSwapRequest.target_employee_id == current_user.id)
        )
    items = q.order_by(ShiftSwapRequest.created_at.desc()).all()
    return [_swap_out(i) for i in items]


@router.post("", response_model=ShiftSwapOut, status_code=status.HTTP_201_CREATED)
def create_shift_swap(
    data: ShiftSwapCreate,
    request: Request,
    current_user: Employee = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    proposed = db.query(Shift).filter(Shift.id == data.proposed_shift_id).first()
    if not proposed:
        raise HTTPException(status_code=404, detail="Предлагаемая смена не найдена")
    if proposed.employee_id != current_user.id:
        raise HTTPException(status_code=400, detail="Можно передавать только свою смену")
    if data.target_employee_id == current_user.id:
        raise HTTPException(status_code=400, detail="Нельзя отправлять запрос самому себе")
    if not db.query(Employee).filter(Employee.id == data.target_employee_id).first():
        raise HTTPException(status_code=404, detail="Сотрудник не найден")
    if data.mutual and not data.requested_shift_id:
        raise HTTPException(status_code=400, detail="Для взаимного обмена выберите смену взамен")
    if data.requested_shift_id:
        requested = db.query(Shift).filter(Shift.id == data.requested_shift_id).first()
        if not requested:
            raise HTTPException(status_code=404, detail="Запрашиваемая смена не найдена")
        if requested.employee_id != data.target_employee_id:
            raise HTTPException(status_code=400, detail="Смена взамен должна принадлежать целевому сотруднику")
    swap = ShiftSwapRequest(
        requester_id=current_user.id,
        target_employee_id=data.target_employee_id,
        proposed_shift_id=data.proposed_shift_id,
        requested_shift_id=data.requested_shift_id,
        mutual=data.mutual,
        status="pending",
    )
    db.add(swap)
    db.commit()
    swap = (
        db.query(ShiftSwapRequest)
        .options(joinedload(ShiftSwapRequest.requester), joinedload(ShiftSwapRequest.target_employee))
        .filter(ShiftSwapRequest.id == swap.id)
        .first()
    )
    log_audit(db, employee_id=current_user.id, action="create", entity_type="shift_swap_request", entity_id=swap.id, new_data=data.model_dump(), request=request)
    return _swap_out(swap)


@router.post("/{swap_id}/approve", response_model=ShiftSwapOut)
def approve_shift_swap(
    swap_id: int,
    request: Request,
    current_user: Employee = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    swap = (
        db.query(ShiftSwapRequest)
        .options(joinedload(ShiftSwapRequest.requester), joinedload(ShiftSwapRequest.target_employee))
        .filter(ShiftSwapRequest.id == swap_id)
        .first()
    )
    if not swap:
        raise HTTPException(status_code=404, detail="Запрос не найден")
    if swap.status != "pending":
        raise HTTPException(status_code=400, detail="Запрос уже обработан")

    perms = get_effective_permissions(db, current_user)
    is_manager = (current_user.role and current_user.role.name == "Administrator") or ("manage_shift_swaps" in perms)
    if not is_manager and swap.target_employee_id != current_user.id:
        raise HTTPException(status_code=403, detail="Недостаточно прав для одобрения этого запроса")

    # Actually swap/transfer shifts
    proposed = db.query(Shift).filter(Shift.id == swap.proposed_shift_id).first()
    if proposed:
        proposed.employee_id = swap.target_employee_id
    if swap.mutual and swap.requested_shift_id:
        requested = db.query(Shift).filter(Shift.id == swap.requested_shift_id).first()
        if requested:
            requested.employee_id = swap.requester_id

    swap.status = "approved"
    db.commit()
    db.refresh(swap)
    log_audit(db, employee_id=current_user.id, action="approve", entity_type="shift_swap_request", entity_id=swap.id, new_data={"status": "approved"}, request=request)
    return _swap_out(swap)


@router.post("/{swap_id}/reject", response_model=ShiftSwapOut)
def reject_shift_swap(
    swap_id: int,
    request: Request,
    current_user: Employee = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    swap = (
        db.query(ShiftSwapRequest)
        .options(joinedload(ShiftSwapRequest.requester), joinedload(ShiftSwapRequest.target_employee))
        .filter(ShiftSwapRequest.id == swap_id)
        .first()
    )
    if not swap:
        raise HTTPException(status_code=404, detail="Запрос не найден")
    if swap.status != "pending":
        raise HTTPException(status_code=400, detail="Запрос уже обработан")

    perms = get_effective_permissions(db, current_user)
    is_manager = (current_user.role and current_user.role.name == "Administrator") or ("manage_shift_swaps" in perms)
    if not is_manager and swap.target_employee_id != current_user.id and swap.requester_id != current_user.id:
        raise HTTPException(status_code=403, detail="Недостаточно прав для отклонения этого запроса")

    swap.status = "rejected"
    db.commit()
    db.refresh(swap)
    log_audit(db, employee_id=current_user.id, action="reject", entity_type="shift_swap_request", entity_id=swap.id, new_data={"status": "rejected"}, request=request)
    return _swap_out(swap)
