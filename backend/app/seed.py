from datetime import datetime, timedelta, timezone
from sqlalchemy.orm import Session
from app.database import Base, SessionLocal, engine
from app.models import (
    Employee,
    EmployeeSkill,
    Guest,
    IpWhitelist,
    Permission,
    Role,
    RolePermission,
    Room,
    Shift,
    Skill,
    Stay,
)
from app.security import hash_password

ALL_PERMISSIONS = [
    ("view_dashboard", "Просмотр панели управления"),
    ("view_guests", "Просмотр списка гостей"),
    ("view_guest_details", "Просмотр персональных и паспортных данных гостей"),
    ("manage_guests", "Создание и редактирование гостей"),
    ("view_rooms", "Просмотр номеров"),
    ("manage_rooms", "Управление номерами и статусами"),
    ("view_stays", "Просмотр проживаний"),
    ("manage_stays", "Создание, заселение, выезд и редактирование проживаний"),
    ("view_employees", "Просмотр сотрудников"),
    ("manage_employees", "Управление сотрудниками"),
    ("manage_roles", "Управление ролями и системными разрешениями"),
    ("grant_permissions", "Выдача и отзыв индивидуальных разрешений"),
    ("view_skills", "Просмотр справочника навыков"),
    ("manage_skills", "Управление навыками и назначение сотрудникам"),
    ("view_shifts", "Просмотр расписания смен"),
    ("manage_shifts", "Создание и редактирование смен"),
    ("manage_shift_swaps", "Одобрение/отклонение запросов на обмен сменами"),
    ("request_temp_access", "Создание запросов на временный доступ"),
    ("approve_temp_access", "Одобрение и отклонение запросов временного доступа"),
    ("view_audit_logs", "Просмотр журнала аудита"),
    ("manage_ip_whitelist", "Управление белым списком IP-адресов"),
]

ROLE_PERMISSION_MAP = {
    "Administrator": [p[0] for p in ALL_PERMISSIONS],
    "Senior": [
        "view_dashboard",
        "view_guests",
        "view_guest_details",
        "manage_guests",
        "view_rooms",
        "manage_rooms",
        "view_stays",
        "manage_stays",
        "view_employees",
        "manage_employees",
        "grant_permissions",
        "view_skills",
        "manage_skills",
        "view_shifts",
        "manage_shifts",
        "manage_shift_swaps",
        "request_temp_access",
        "approve_temp_access",
        "view_audit_logs",
    ],
    "Receptionist": [
        "view_dashboard",
        "view_guests",
        "manage_guests",
        "view_rooms",
        "manage_rooms",
        "view_stays",
        "manage_stays",
        "view_skills",
        "view_shifts",
        "request_temp_access",
    ],
}


def seed_database(db: Session) -> None:
    # 1. Permissions
    perm_objs: dict[str, Permission] = {}
    for name, desc in ALL_PERMISSIONS:
        p = db.query(Permission).filter(Permission.name == name).first()
        if not p:
            p = Permission(name=name, description=desc)
            db.add(p)
            db.flush()
        perm_objs[name] = p

    # 2. Roles
    role_descriptions = {
        "Administrator": "Полный доступ ко всем разделам и настройкам системы",
        "Senior": "Старший администратор: управление сотрудниками, сменами и временными правами",
        "Receptionist": "Сотрудник ресепшена: работа с гостями, номерами и проживаниями",
    }
    role_objs: dict[str, Role] = {}
    for r_name, r_desc in role_descriptions.items():
        r = db.query(Role).filter(Role.name == r_name).first()
        if not r:
            r = Role(name=r_name, description=r_desc)
            db.add(r)
            db.flush()
        role_objs[r_name] = r

    # 3. Role-Permissions
    for r_name, perm_names in ROLE_PERMISSION_MAP.items():
        role = role_objs[r_name]
        existing_ids = {
            rp.permission_id
            for rp in db.query(RolePermission).filter(RolePermission.role_id == role.id).all()
        }
        for pname in perm_names:
            pid = perm_objs[pname].id
            if pid not in existing_ids:
                db.add(RolePermission(role_id=role.id, permission_id=pid))
    db.flush()

    # 4. Default Employees (only if empty)
    if db.query(Employee).count() == 0:
        admin = Employee(
            login="admin",
            password_hash=hash_password("admin123"),
            first_name="Алексей",
            last_name="Смирнов",
            middle_name="Игоревич",
            email="admin@hotel.local",
            phone="+7 (900) 100-00-01",
            role_id=role_objs["Administrator"].id,
            is_active=True,
        )
        senior = Employee(
            login="senior",
            password_hash=hash_password("senior123"),
            first_name="Елена",
            last_name="Козлова",
            middle_name="Сергеевна",
            email="senior@hotel.local",
            phone="+7 (900) 100-00-02",
            role_id=role_objs["Senior"].id,
            is_active=True,
        )
        receptionist = Employee(
            login="reception",
            password_hash=hash_password("reception123"),
            first_name="Иван",
            last_name="Петров",
            middle_name="Андреевич",
            email="reception@hotel.local",
            phone="+7 (900) 100-00-03",
            role_id=role_objs["Receptionist"].id,
            is_active=True,
        )
        db.add_all([admin, senior, receptionist])
        db.flush()

        # 5. Skills
        skills_data = [
            ("Английский язык", "Свободное общение с иностранными гостями"),
            ("Система бронирования", "Уверенная работа с PMS и каналами бронирования"),
            ("Конфликтология", "Урегулирование сложных и конфликтных ситуаций"),
            ("VIP-обслуживание", "Стандарты работы с VIP-гостями"),
        ]
        skills = [Skill(name=n, description=d) for n, d in skills_data]
        db.add_all(skills)
        db.flush()

        db.add_all([
            EmployeeSkill(employee_id=senior.id, skill_id=skills[0].id, proficiency_level="Продвинутый"),
            EmployeeSkill(employee_id=senior.id, skill_id=skills[2].id, proficiency_level="Эксперт"),
            EmployeeSkill(employee_id=receptionist.id, skill_id=skills[1].id, proficiency_level="Продвинутый"),
        ])

        # 6. IP Whitelist defaults
        db.add_all([
            IpWhitelist(ip_address="127.0.0.1", description="Локальный сервер (IPv4)", added_by=admin.id, is_active=True),
            IpWhitelist(ip_address="::1", description="Локальный сервер (IPv6)", added_by=admin.id, is_active=True),
        ])

        # 7. Rooms
        rooms = [
            Room(room_number="101", room_type="Стандарт", capacity=2, status="Occupied"),
            Room(room_number="102", room_type="Стандарт", capacity=2, status="Free"),
            Room(room_number="103", room_type="Комфорт", capacity=2, status="Cleaning"),
            Room(room_number="201", room_type="Полулюкс", capacity=3, status="Free"),
            Room(room_number="202", room_type="Люкс", capacity=4, status="Occupied"),
            Room(room_number="301", room_type="Президентский", capacity=4, status="Maintenance"),
        ]
        db.add_all(rooms)
        db.flush()

        # 8. Guests
        guests = [
            Guest(
                first_name="Дмитрий",
                last_name="Волков",
                middle_name="Олегович",
                phone="+7 (916) 555-12-34",
                email="volkov@example.com",
                document_type="Паспорт РФ",
                document_number="4512 889900",
            ),
            Guest(
                first_name="Анна",
                last_name="Соколова",
                middle_name="Викторовна",
                phone="+7 (926) 444-56-78",
                email="sokolova@example.com",
                document_type="Паспорт РФ",
                document_number="4515 112233",
            ),
            Guest(
                first_name="Михаил",
                last_name="Морозов",
                middle_name="Петрович",
                phone="+7 (903) 333-77-99",
                email="morozov@example.com",
                document_type="Загранпаспорт",
                document_number="75 9876543",
            ),
        ]
        db.add_all(guests)
        db.flush()

        # 9. Stays
        now = datetime.now(timezone.utc)
        db.add_all([
            Stay(
                guest_id=guests[0].id,
                room_id=rooms[0].id,
                check_in=now - timedelta(days=1),
                check_out=now + timedelta(days=2),
                actual_check_in=now - timedelta(days=1),
                diet_preferences="Без глютена",
                allergies="Арахис",
                special_requests="Тихий номер, дополнительная подушка",
                status="checked_in",
            ),
            Stay(
                guest_id=guests[1].id,
                room_id=rooms[4].id,
                check_in=now - timedelta(hours=5),
                check_out=now + timedelta(days=3),
                actual_check_in=now - timedelta(hours=5),
                special_requests="Поздний выезд",
                status="checked_in",
            ),
            Stay(
                guest_id=guests[2].id,
                room_id=rooms[1].id,
                check_in=now + timedelta(days=1),
                check_out=now + timedelta(days=4),
                status="planned",
            ),
        ])

        # 10. Shifts
        today_8 = now.replace(hour=8, minute=0, second=0, microsecond=0)
        db.add_all([
            Shift(employee_id=receptionist.id, start_at=today_8, end_at=today_8 + timedelta(hours=12), status="active"),
            Shift(employee_id=senior.id, start_at=today_8 + timedelta(days=1), end_at=today_8 + timedelta(days=1, hours=12), status="scheduled"),
            Shift(employee_id=receptionist.id, start_at=today_8 + timedelta(days=2), end_at=today_8 + timedelta(days=2, hours=12), status="scheduled"),
        ])

    db.commit()


if __name__ == "__main__":
    Base.metadata.create_all(bind=engine)
    session = SessionLocal()
    try:
        seed_database(session)
        print("База данных успешно инициализирована и заполнена тестовыми данными.")
    finally:
        session.close()
