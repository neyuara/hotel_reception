import React from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Award, BedDouble, CalendarClock, ClipboardList, KeyRound,
  LayoutDashboard, LogOut, Repeat, Shield, ShieldCheck, User, Users, Wifi
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const NAV_ITEMS = [
  { to: '/', label: 'Панель управления', icon: LayoutDashboard, perm: 'view_dashboard' },
  { to: '/guests', label: 'Гости', icon: Users, perm: 'view_guests' },
  { to: '/rooms', label: 'Номера', icon: BedDouble, perm: 'view_rooms' },
  { to: '/stays', label: 'Проживания', icon: ClipboardList, perm: 'view_stays' },
  { to: '/employees', label: 'Сотрудники', icon: User, perm: 'view_employees' },
  { to: '/roles', label: 'Роли и права', icon: Shield, perm: 'manage_roles' },
  { to: '/skills', label: 'Навыки', icon: Award, perm: 'view_skills' },
  { to: '/shifts', label: 'Смены', icon: CalendarClock, perm: 'view_shifts' },
  { to: '/shift-swaps', label: 'Обмен сменами', icon: Repeat },
  { to: '/temp-access', label: 'Временный доступ', icon: KeyRound },
  { to: '/audit-logs', label: 'Журнал аудита', icon: ShieldCheck, perm: 'view_audit_logs' },
  { to: '/ip-whitelist', label: 'IP Whitelist', icon: Wifi, perm: 'manage_ip_whitelist' },
  { to: '/profile', label: 'Профиль', icon: User },
];

export const Layout: React.FC = () => {
  const { user, logout, hasPermission } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-text">Hotel Reception</span>
        </div>
        <nav style={{ flex: 1 }}>
          {NAV_ITEMS.filter((item) => !item.perm || hasPermission(item.perm)).map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
              >
                <Icon size={18} />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>
      </aside>

      <div className="main">
        <header className="topbar">
          <div className="muted">
            {user?.last_name} {user?.first_name} ({user?.role?.name})
          </div>
          <button className="btn btn-sm" onClick={handleLogout}>
            <LogOut size={15} /> Выйти
          </button>
        </header>
        <main className="content">
          <Outlet />
        </main>
      </div>
    </div>
  );
};
