from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session
from app.audit import log_audit
from app.database import get_db
from app.dependencies import require_permission
from app.models import Employee, IpWhitelist
from app.schemas import IpWhitelistCreate, IpWhitelistOut, IpWhitelistUpdate

router = APIRouter(prefix="/api/ip-whitelist", tags=["Белый список IP"])


@router.get("", response_model=list[IpWhitelistOut])
def list_ips(
    current_user: Employee = Depends(require_permission("manage_ip_whitelist")),
    db: Session = Depends(get_db),
):
    return db.query(IpWhitelist).order_by(IpWhitelist.created_at.desc()).all()


@router.post("", response_model=IpWhitelistOut, status_code=status.HTTP_201_CREATED)
def add_ip(
    data: IpWhitelistCreate,
    request: Request,
    current_user: Employee = Depends(require_permission("manage_ip_whitelist")),
    db: Session = Depends(get_db),
):
    if db.query(IpWhitelist).filter(IpWhitelist.ip_address == data.ip_address).first():
        raise HTTPException(status_code=400, detail="Этот IP-адрес уже добавлен")
    item = IpWhitelist(
        ip_address=data.ip_address,
        description=data.description,
        is_active=data.is_active,
        added_by=current_user.id,
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    log_audit(db, employee_id=current_user.id, action="create", entity_type="ip_whitelist", entity_id=item.id, new_data=data.model_dump(), request=request)
    return item


@router.put("/{ip_id}", response_model=IpWhitelistOut)
def update_ip(
    ip_id: int,
    data: IpWhitelistUpdate,
    request: Request,
    current_user: Employee = Depends(require_permission("manage_ip_whitelist")),
    db: Session = Depends(get_db),
):
    item = db.query(IpWhitelist).filter(IpWhitelist.id == ip_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Запись не найдена")
    updates = data.model_dump(exclude_unset=True)
    for k, v in updates.items():
        setattr(item, k, v)
    db.commit()
    db.refresh(item)
    log_audit(db, employee_id=current_user.id, action="update", entity_type="ip_whitelist", entity_id=item.id, new_data=updates, request=request)
    return item


@router.delete("/{ip_id}")
def delete_ip(
    ip_id: int,
    request: Request,
    current_user: Employee = Depends(require_permission("manage_ip_whitelist")),
    db: Session = Depends(get_db),
):
    item = db.query(IpWhitelist).filter(IpWhitelist.id == ip_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Запись не найдена")
    db.delete(item)
    db.commit()
    log_audit(db, employee_id=current_user.id, action="delete", entity_type="ip_whitelist", entity_id=ip_id, request=request)
    return {"message": "IP-адрес удалён"}
