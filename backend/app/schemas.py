from datetime import date, datetime
from typing import Any
from pydantic import BaseModel, ConfigDict, EmailStr, Field


class ORMModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# --- Auth ---
class LoginRequest(BaseModel):
    login: str
    password: str


class RoleShort(ORMModel):
    id: int
    name: str
    description: str | None = None


class UserProfile(ORMModel):
    id: int
    login: str
    first_name: str
    last_name: str
    middle_name: str | None = None
    email: str | None = None
    phone: str | None = None
    role_id: int
    role: RoleShort | None = None
    is_active: bool
    permissions: list[str] = []


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserProfile


# --- Roles & Permissions ---
class PermissionOut(ORMModel):
    id: int
    name: str
    description: str | None = None
    created_at: datetime


class PermissionCreate(BaseModel):
    name: str
    description: str | None = None


class RoleOut(ORMModel):
    id: int
    name: str
    description: str | None = None
    created_at: datetime
    updated_at: datetime
    permissions: list[PermissionOut] = []


class RoleCreate(BaseModel):
    name: str
    description: str | None = None
    permission_ids: list[int] = []


class RoleUpdate(BaseModel):
    name: str | None = None
    description: str | None = None
    permission_ids: list[int] | None = None


class EmployeePermissionCreate(BaseModel):
    employee_id: int
    permission_id: int
    expires_at: datetime | None = None


class EmployeePermissionOut(ORMModel):
    id: int
    employee_id: int
    permission_id: int
    permission_name: str | None = None
    granted_by: int | None = None
    granted_at: datetime
    expires_at: datetime | None = None
    revoked_by: int | None = None
    revoked_at: datetime | None = None
    is_active: bool


# --- Skills ---
class SkillCreate(BaseModel):
    name: str
    description: str | None = None


class SkillUpdate(BaseModel):
    name: str | None = None
    description: str | None = None


class SkillOut(ORMModel):
    id: int
    name: str
    description: str | None = None


class EmployeeSkillCreate(BaseModel):
    employee_id: int
    skill_id: int
    proficiency_level: str = "Средний"


class EmployeeSkillOut(ORMModel):
    id: int
    employee_id: int
    skill_id: int
    skill_name: str | None = None
    proficiency_level: str


# --- Employees ---
class EmployeeCreate(BaseModel):
    login: str = Field(..., min_length=3, max_length=100)
    password: str = Field(..., min_length=6)
    first_name: str
    last_name: str
    middle_name: str | None = None
    email: str | None = None
    phone: str | None = None
    role_id: int
    is_active: bool = True


class EmployeeUpdate(BaseModel):
    first_name: str | None = None
    last_name: str | None = None
    middle_name: str | None = None
    email: str | None = None
    phone: str | None = None
    role_id: int | None = None
    is_active: bool | None = None
    password: str | None = None


class EmployeeOut(ORMModel):
    id: int
    login: str
    first_name: str
    last_name: str
    middle_name: str | None = None
    email: str | None = None
    phone: str | None = None
    role_id: int
    role_name: str | None = None
    is_active: bool
    created_at: datetime
    updated_at: datetime
    skills: list[EmployeeSkillOut] = []


# --- Guests ---
class GuestCreate(BaseModel):
    first_name: str
    last_name: str
    middle_name: str | None = None
    phone: str | None = None
    email: str | None = None
    document_type: str | None = None
    document_number: str | None = None


class GuestUpdate(BaseModel):
    first_name: str | None = None
    last_name: str | None = None
    middle_name: str | None = None
    phone: str | None = None
    email: str | None = None
    document_type: str | None = None
    document_number: str | None = None


class GuestOut(ORMModel):
    id: int
    first_name: str
    last_name: str
    middle_name: str | None = None
    phone: str | None = None
    email: str | None = None
    document_type: str | None = None
    document_number: str | None = None
    created_at: datetime
    updated_at: datetime


# --- Rooms ---
class RoomCreate(BaseModel):
    room_number: str
    room_type: str
    capacity: int = Field(default=2, ge=1)
    status: str = "Free"


class RoomUpdate(BaseModel):
    room_number: str | None = None
    room_type: str | None = None
    capacity: int | None = Field(default=None, ge=1)
    status: str | None = None


class RoomOut(ORMModel):
    id: int
    room_number: str
    room_type: str
    capacity: int
    status: str
    current_guest: str | None = None


# --- Stays ---
class StayCreate(BaseModel):
    guest_id: int
    room_id: int
    check_in: datetime
    check_out: datetime
    diet_preferences: str | None = None
    allergies: str | None = None
    special_requests: str | None = None
    notes: str | None = None
    status: str = "planned"


class StayUpdate(BaseModel):
    guest_id: int | None = None
    room_id: int | None = None
    check_in: datetime | None = None
    check_out: datetime | None = None
    actual_check_in: datetime | None = None
    actual_check_out: datetime | None = None
    diet_preferences: str | None = None
    allergies: str | None = None
    special_requests: str | None = None
    notes: str | None = None
    status: str | None = None


class StayOut(ORMModel):
    id: int
    guest_id: int
    guest_name: str | None = None
    room_id: int
    room_number: str | None = None
    check_in: datetime
    check_out: datetime
    actual_check_in: datetime | None = None
    actual_check_out: datetime | None = None
    diet_preferences: str | None = None
    allergies: str | None = None
    special_requests: str | None = None
    notes: str | None = None
    status: str
    created_at: datetime
    updated_at: datetime


# --- Shifts ---
class ShiftGenerateRequest(BaseModel):
    start_at: datetime  # exact start of the first shift (frontend converts local time to UTC)
    start_date: date | None = None  # local calendar date of the first day (defaults to UTC date of start_at)
    end_date: date      # inclusive last calendar day
    employee_ids: list[int]
    duration_hours: int = 8
    skip_weekends: bool = False
    overwrite: bool = False


class ShiftGenerateOut(BaseModel):
    created: int
    skipped: int
    from_date: date
    to_date: date


class ShiftCreate(BaseModel):
    employee_id: int
    start_at: datetime
    end_at: datetime
    status: str = "scheduled"


class ShiftUpdate(BaseModel):
    employee_id: int | None = None
    start_at: datetime | None = None
    end_at: datetime | None = None
    status: str | None = None


class ShiftOut(ORMModel):
    id: int
    employee_id: int
    employee_name: str | None = None
    start_at: datetime
    end_at: datetime
    status: str
    created_at: datetime
    updated_at: datetime


# --- Shift Swap Requests ---
class ShiftSwapCreate(BaseModel):
    target_employee_id: int
    proposed_shift_id: int
    requested_shift_id: int | None = None
    mutual: bool = True


class ShiftSwapOut(ORMModel):
    id: int
    requester_id: int
    requester_name: str | None = None
    target_employee_id: int
    target_employee_name: str | None = None
    proposed_shift_id: int
    requested_shift_id: int | None = None
    mutual: bool
    status: str
    created_at: datetime
    updated_at: datetime


# --- Temporary Access Requests ---
class TempAccessCreate(BaseModel):
    employee_id: int | None = None
    permission_id: int
    reason: str
    expires_at: datetime


class TempAccessOut(ORMModel):
    id: int
    employee_id: int
    employee_name: str | None = None
    permission_id: int
    permission_name: str | None = None
    requested_by: int
    requester_name: str | None = None
    reason: str
    status: str
    requested_at: datetime
    expires_at: datetime
    approved_by: int | None = None
    approved_at: datetime | None = None


# --- IP Whitelist ---
class IpWhitelistCreate(BaseModel):
    ip_address: str
    description: str | None = None
    is_active: bool = True


class IpWhitelistUpdate(BaseModel):
    ip_address: str | None = None
    description: str | None = None
    is_active: bool | None = None


class IpWhitelistOut(ORMModel):
    id: int
    ip_address: str
    description: str | None = None
    added_by: int | None = None
    created_at: datetime
    is_active: bool


# --- Audit Logs ---
class AuditLogOut(ORMModel):
    id: int
    employee_id: int | None = None
    employee_name: str | None = None
    action: str
    entity_type: str
    entity_id: int | None = None
    old_data: dict[str, Any] | None = None
    new_data: dict[str, Any] | None = None
    ip_address: str | None = None
    created_at: datetime
