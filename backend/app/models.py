from datetime import datetime, timezone
from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    ForeignKey,
    Integer,
    JSON,
    String,
    Text,
    TypeDecorator,
    UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import relationship
from app.database import Base


def utcnow():
    return datetime.now(timezone.utc)


class UTCDateTime(TypeDecorator):
    """Keeps datetimes timezone-aware (UTC) on SQLite, which strips tzinfo on store."""

    impl = DateTime(timezone=True)
    cache_ok = True

    def load_dialect_impl(self, dialect):
        if dialect.name == "sqlite":
            return dialect.type_descriptor(DateTime())
        return dialect.type_descriptor(DateTime(timezone=True))

    def process_bind_param(self, value, dialect):
        if value is None:
            return None
        if value.tzinfo is None:
            value = value.replace(tzinfo=timezone.utc)
        else:
            value = value.astimezone(timezone.utc)
        if dialect.name == "sqlite":
            return value.replace(tzinfo=None)
        return value

    def process_result_value(self, value, dialect):
        if value is None:
            return None
        if value.tzinfo is None:
            return value.replace(tzinfo=timezone.utc)
        return value.astimezone(timezone.utc)


JSONType = JSON().with_variant(JSONB(), "postgresql")


# 1. employees — Сотрудники
class Employee(Base):
    __tablename__ = "employees"

    id = Column(Integer, primary_key=True, index=True)
    login = Column(String(100), unique=True, nullable=False, index=True)
    password_hash = Column(String(255), nullable=False)
    first_name = Column(String(100), nullable=False)
    last_name = Column(String(100), nullable=False)
    middle_name = Column(String(100), nullable=True)
    email = Column(String(150), unique=True, nullable=True)
    phone = Column(String(50), nullable=True)
    role_id = Column(Integer, ForeignKey("roles.id"), nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(UTCDateTime, default=utcnow, nullable=False)
    updated_at = Column(UTCDateTime, default=utcnow, onupdate=utcnow, nullable=False)

    role = relationship("Role", back_populates="employees")
    employee_permissions = relationship(
        "EmployeePermission",
        foreign_keys="EmployeePermission.employee_id",
        back_populates="employee",
        cascade="all, delete-orphan",
    )
    employee_skills = relationship(
        "EmployeeSkill",
        back_populates="employee",
        cascade="all, delete-orphan",
    )
    shifts = relationship("Shift", back_populates="employee", cascade="all, delete-orphan")


# 2. roles — Роли
class Role(Base):
    __tablename__ = "roles"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), unique=True, nullable=False)
    description = Column(Text, nullable=True)
    created_at = Column(UTCDateTime, default=utcnow, nullable=False)
    updated_at = Column(UTCDateTime, default=utcnow, onupdate=utcnow, nullable=False)

    employees = relationship("Employee", back_populates="role")
    role_permissions = relationship(
        "RolePermission", back_populates="role", cascade="all, delete-orphan"
    )


# 3. permissions — Разрешения
class Permission(Base):
    __tablename__ = "permissions"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), unique=True, nullable=False, index=True)
    description = Column(Text, nullable=True)
    created_at = Column(UTCDateTime, default=utcnow, nullable=False)

    role_permissions = relationship(
        "RolePermission", back_populates="permission", cascade="all, delete-orphan"
    )


# 4. role_permissions — Разрешения ролей
class RolePermission(Base):
    __tablename__ = "role_permissions"
    __table_args__ = (UniqueConstraint("role_id", "permission_id", name="uq_role_permission"),)

    id = Column(Integer, primary_key=True, index=True)
    role_id = Column(Integer, ForeignKey("roles.id", ondelete="CASCADE"), nullable=False)
    permission_id = Column(Integer, ForeignKey("permissions.id", ondelete="CASCADE"), nullable=False)

    role = relationship("Role", back_populates="role_permissions")
    permission = relationship("Permission", back_populates="role_permissions")


# 5. employee_permissions — Индивидуальные разрешения сотрудников
class EmployeePermission(Base):
    __tablename__ = "employee_permissions"

    id = Column(Integer, primary_key=True, index=True)
    employee_id = Column(Integer, ForeignKey("employees.id", ondelete="CASCADE"), nullable=False)
    permission_id = Column(Integer, ForeignKey("permissions.id", ondelete="CASCADE"), nullable=False)
    granted_by = Column(Integer, ForeignKey("employees.id"), nullable=True)
    granted_at = Column(UTCDateTime, default=utcnow, nullable=False)
    expires_at = Column(UTCDateTime, nullable=True)
    revoked_by = Column(Integer, ForeignKey("employees.id"), nullable=True)
    revoked_at = Column(UTCDateTime, nullable=True)
    is_active = Column(Boolean, default=True, nullable=False)

    employee = relationship("Employee", foreign_keys=[employee_id], back_populates="employee_permissions")
    permission = relationship("Permission")
    granter = relationship("Employee", foreign_keys=[granted_by])
    revoker = relationship("Employee", foreign_keys=[revoked_by])


# 6. skills — Навыки
class Skill(Base):
    __tablename__ = "skills"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(150), unique=True, nullable=False)
    description = Column(Text, nullable=True)

    employee_skills = relationship("EmployeeSkill", back_populates="skill", cascade="all, delete-orphan")


# 7. employee_skills — Навыки сотрудников
class EmployeeSkill(Base):
    __tablename__ = "employee_skills"
    __table_args__ = (UniqueConstraint("employee_id", "skill_id", name="uq_employee_skill"),)

    id = Column(Integer, primary_key=True, index=True)
    employee_id = Column(Integer, ForeignKey("employees.id", ondelete="CASCADE"), nullable=False)
    skill_id = Column(Integer, ForeignKey("skills.id", ondelete="CASCADE"), nullable=False)
    proficiency_level = Column(String(50), nullable=False, default="Средний")

    employee = relationship("Employee", back_populates="employee_skills")
    skill = relationship("Skill", back_populates="employee_skills")


# 8. ip_whitelist — Разрешённые IP-адреса
class IpWhitelist(Base):
    __tablename__ = "ip_whitelist"

    id = Column(Integer, primary_key=True, index=True)
    ip_address = Column(String(64), unique=True, nullable=False, index=True)
    description = Column(String(255), nullable=True)
    added_by = Column(Integer, ForeignKey("employees.id"), nullable=True)
    created_at = Column(UTCDateTime, default=utcnow, nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)

    creator = relationship("Employee", foreign_keys=[added_by])


# 9. audit_logs — Журнал аудита
class AuditLog(Base):
    __tablename__ = "audit_logs"

    id = Column(Integer, primary_key=True, index=True)
    employee_id = Column(Integer, ForeignKey("employees.id"), nullable=True)
    action = Column(String(100), nullable=False, index=True)
    entity_type = Column(String(100), nullable=False, index=True)
    entity_id = Column(Integer, nullable=True)
    old_data = Column(JSONType, nullable=True)
    new_data = Column(JSONType, nullable=True)
    ip_address = Column(String(64), nullable=True)
    created_at = Column(UTCDateTime, default=utcnow, nullable=False, index=True)

    employee = relationship("Employee", foreign_keys=[employee_id])


# 10. shifts — Рабочие смены
class Shift(Base):
    __tablename__ = "shifts"

    id = Column(Integer, primary_key=True, index=True)
    employee_id = Column(Integer, ForeignKey("employees.id", ondelete="CASCADE"), nullable=False)
    start_at = Column(UTCDateTime, nullable=False)
    end_at = Column(UTCDateTime, nullable=False)
    status = Column(String(50), nullable=False, default="scheduled")  # scheduled, active, completed, cancelled
    created_at = Column(UTCDateTime, default=utcnow, nullable=False)
    updated_at = Column(UTCDateTime, default=utcnow, onupdate=utcnow, nullable=False)

    employee = relationship("Employee", back_populates="shifts")


# 11. shift_swap_requests — Запросы на обмен сменами
class ShiftSwapRequest(Base):
    __tablename__ = "shift_swap_requests"

    id = Column(Integer, primary_key=True, index=True)
    requester_id = Column(Integer, ForeignKey("employees.id"), nullable=False)
    target_employee_id = Column(Integer, ForeignKey("employees.id"), nullable=False)
    proposed_shift_id = Column(Integer, ForeignKey("shifts.id", ondelete="CASCADE"), nullable=False)
    requested_shift_id = Column(Integer, ForeignKey("shifts.id", ondelete="SET NULL"), nullable=True)
    mutual = Column(Boolean, default=True, nullable=False)
    status = Column(String(50), nullable=False, default="pending")  # pending, approved, rejected, cancelled
    created_at = Column(UTCDateTime, default=utcnow, nullable=False)
    updated_at = Column(UTCDateTime, default=utcnow, onupdate=utcnow, nullable=False)

    requester = relationship("Employee", foreign_keys=[requester_id])
    target_employee = relationship("Employee", foreign_keys=[target_employee_id])
    proposed_shift = relationship("Shift", foreign_keys=[proposed_shift_id])
    requested_shift = relationship("Shift", foreign_keys=[requested_shift_id])


# 12. temporary_access_requests — Запросы временного доступа
class TemporaryAccessRequest(Base):
    __tablename__ = "temporary_access_requests"

    id = Column(Integer, primary_key=True, index=True)
    employee_id = Column(Integer, ForeignKey("employees.id"), nullable=False)
    permission_id = Column(Integer, ForeignKey("permissions.id"), nullable=False)
    requested_by = Column(Integer, ForeignKey("employees.id"), nullable=False)
    reason = Column(Text, nullable=False)
    status = Column(String(50), nullable=False, default="pending")  # pending, approved, rejected
    requested_at = Column(UTCDateTime, default=utcnow, nullable=False)
    expires_at = Column(UTCDateTime, nullable=False)
    approved_by = Column(Integer, ForeignKey("employees.id"), nullable=True)
    approved_at = Column(UTCDateTime, nullable=True)

    employee = relationship("Employee", foreign_keys=[employee_id])
    permission = relationship("Permission")
    requester = relationship("Employee", foreign_keys=[requested_by])
    approver = relationship("Employee", foreign_keys=[approved_by])


# 13. guests — Гости
class Guest(Base):
    __tablename__ = "guests"

    id = Column(Integer, primary_key=True, index=True)
    first_name = Column(String(100), nullable=False)
    last_name = Column(String(100), nullable=False)
    middle_name = Column(String(100), nullable=True)
    phone = Column(String(50), nullable=True)
    email = Column(String(150), nullable=True)
    document_type = Column(String(100), nullable=True)
    document_number = Column(String(100), nullable=True)
    created_at = Column(UTCDateTime, default=utcnow, nullable=False)
    updated_at = Column(UTCDateTime, default=utcnow, onupdate=utcnow, nullable=False)

    stays = relationship("Stay", back_populates="guest", cascade="all, delete-orphan")


# 14. rooms — Номера
class Room(Base):
    __tablename__ = "rooms"

    id = Column(Integer, primary_key=True, index=True)
    room_number = Column(String(20), unique=True, nullable=False, index=True)
    room_type = Column(String(100), nullable=False)
    capacity = Column(Integer, nullable=False, default=2)
    status = Column(String(50), nullable=False, default="Free")  # Free, Occupied, Cleaning, Maintenance

    stays = relationship("Stay", back_populates="room")


# 15. stays — Проживания
class Stay(Base):
    __tablename__ = "stays"

    id = Column(Integer, primary_key=True, index=True)
    guest_id = Column(Integer, ForeignKey("guests.id", ondelete="CASCADE"), nullable=False)
    room_id = Column(Integer, ForeignKey("rooms.id"), nullable=False)
    check_in = Column(UTCDateTime, nullable=False)
    check_out = Column(UTCDateTime, nullable=False)
    actual_check_in = Column(UTCDateTime, nullable=True)
    actual_check_out = Column(UTCDateTime, nullable=True)
    diet_preferences = Column(Text, nullable=True)
    allergies = Column(Text, nullable=True)
    special_requests = Column(Text, nullable=True)
    notes = Column(Text, nullable=True)
    status = Column(String(50), nullable=False, default="planned")  # planned, checked_in, checked_out, cancelled
    created_at = Column(UTCDateTime, default=utcnow, nullable=False)
    updated_at = Column(UTCDateTime, default=utcnow, onupdate=utcnow, nullable=False)

    guest = relationship("Guest", back_populates="stays")
    room = relationship("Room", back_populates="stays")
