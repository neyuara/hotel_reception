import React, { useEffect, useRef, useState } from 'react';
import { NavLink, Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { Guest, Room, Shift } from '../types';
import {
  LayoutDashboard, BookOpen, BedDouble, Users, CalendarClock, ArrowLeftRight,
  KeyRound, UserCog, Shield, Sparkles, ClipboardList, Globe, LogOut, X, Hotel, Search
} from 'lucide-react';

const NAV = [
  { to: '/', label: 'Панель', hint: 'Обстановка отеля и задачи на сегодня', icon: LayoutDashboard, end: true, perm: 'view_dashboard' as const },
  { to: '/stays', label: 'Проживания', hint: 'Заезды, выезды, заселение гостей', icon: BookOpen, perm: 'view_stays' as const },
  { to: '/rooms', label: 'Номера', hint: 'Шахматка и статусы номерного фонда', icon: BedDouble, perm: 'view_rooms' as const },
  { to: '/guests', label: 'Гости', hint: 'Карточки гостей и контакты', icon: Users, perm: 'view_guests' as const },
  { to: '/shifts', label: 'Смены', hint: 'График смен (лента времени)', icon: CalendarClock, perm: 'view_shifts' as const },
  { to: '/shift-swaps', label: 'Обмен сменами', hint: 'Запросы на обмен сменами', icon: ArrowLeftRight, perm: null },
  { to: '/temp-access', label: 'Доступы', hint: 'Временные разрешения сотрудникам', icon: KeyRound, perm: null },
  { to: '/employees', label: 'Сотрудники', hint: 'Список сотрудников и учетные записи', icon: UserCog, perm: 'view_employees' as const },
  { to: '/roles', label: 'Роли', hint: 'Роли и права доступа', icon: Shield, perm: 'manage_roles' as const },
  { to: '/skills', label: 'Навыки', hint: 'Навыки сотрудников', icon: Sparkles, perm: 'view_skills' as const },
  { to: '/audit-logs', label: 'Журнал', hint: 'Аудит действий в системе', icon: ClipboardList, perm: 'view_audit_logs' as const },
  { to: '/ip-whitelist', label: 'IP-доступ', hint: 'Белый список IP-адресов', icon: Globe, perm: 'manage_ip_whitelist' as const },
];

type SearchResult = { label: string; sub: string; to: string };

function titleFor(path: string): string {
  if (path === '/') return 'Панель ресепшена';
  const found = NAV.find((n) => n.to !== '/' && path.startsWith(n.to));
  return found ? found.label : 'Hotel Reception';
}

export const Layout: React.FC = () => {
  const { user, logout, hasPermission } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const searchBoxRef = useRef<HTMLDivElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const pageTitle = titleFor(location.pathname);
  const initials = user ? `${(user.first_name || '')[0] || ''}${(user.last_name || '')[0] || ''}`.toUpperCase() : 'U';
  const visible = NAV.filter((n) => !n.perm || hasPermission(n.perm));
  const canViewGuests = hasPermission('view_guests');
  const canViewRooms = hasPermission('view_rooms');
  const canViewShifts = hasPermission('view_shifts');

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [shiftLabel, setShiftLabel] = useState('—');

  useEffect(() => { setMenuOpen(false); setSearchOpen(false); setQuery(''); }, [location.pathname]);

  // Live "who is on shift now" indicator in the topbar
  useEffect(() => {
    if (!canViewShifts) { setShiftLabel('—'); return; }
    let cancelled = false;
    const refresh = async () => {
      try {
        const shifts = await api.get<Shift[]>('/api/shifts');
        if (cancelled) return;
        const t = Date.now();
        const active = shifts.filter(
          (sh) => sh.status !== 'cancelled' && new Date(sh.start_at).getTime() <= t && new Date(sh.end_at).getTime() >= t
        );
        const names = [...new Set(active.map((sh) => sh.employee_name).filter(Boolean))] as string[];
        setShiftLabel(names.length ? names.slice(0, 2).join(', ') + (names.length > 2 ? ` +${names.length - 2}` : '') : 'никто не на смене');
      } catch {
        if (!cancelled) setShiftLabel('—');
      }
    };
    refresh();
    const timer = window.setInterval(refresh, 60_000);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, [canViewShifts, location.pathname]);

  // Quick search across guests and rooms
  useEffect(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 2 || (!canViewGuests && !canViewRooms)) {
      setResults([]);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const [guests, rooms] = await Promise.all([
          canViewGuests ? api.get<Guest[]>('/api/guests') : Promise.resolve([] as Guest[]),
          canViewRooms ? api.get<Room[]>('/api/rooms') : Promise.resolve([] as Room[]),
        ]);
        if (cancelled) return;
        const found: SearchResult[] = [
          ...rooms.filter((r) => r.room_number.toLowerCase().includes(q) || r.room_type.toLowerCase().includes(q))
            .slice(0, 5)
            .map((r) => ({ label: `№ ${r.room_number}`, sub: `${r.room_type} · ${r.status}`, to: '/rooms' })),
          ...guests.filter((g) => `${g.last_name} ${g.first_name} ${g.middle_name || ''} ${g.phone || ''}`.toLowerCase().includes(q))
            .slice(0, 5)
            .map((g) => ({ label: `${g.last_name} ${g.first_name}`, sub: g.phone || 'Гость', to: '/guests' })),
        ];
        setResults(found.slice(0, 8));
      } catch {
        if (!cancelled) setResults([]);
      }
    }, 150);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [query, canViewGuests, canViewRooms]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
      } else if (e.key === 'Escape') {
        setSearchOpen(false);
        setMenuOpen(false);
        inputRef.current?.blur();
      }
    };
    const onClickOutside = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) setSearchOpen(false);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onClickOutside);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousedown', onClickOutside);
    };
  }, []);

  const goToResult = (to: string) => {
    setQuery('');
    setResults([]);
    setSearchOpen(false);
    navigate(to);
  };

  return (
    <div className={`app-shell ${menuOpen ? 'menu-open' : ''}`}>
      <aside className="rail">
        <button
          className={`rail-brand ${menuOpen ? 'active' : ''}`}
          title={menuOpen ? 'Свернуть меню' : 'Открыть меню разделов'}
          aria-expanded={menuOpen}
          aria-label="Меню разделов"
          onClick={() => setMenuOpen((v) => !v)}
          style={{ cursor: 'pointer', border: 'none' }}
        >
          HR
        </button>
        <nav className="rail-nav">
          {visible.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) => `rail-link ${isActive ? 'active' : ''}`}
                title={item.label}
              >
                <Icon size={20} strokeWidth={1.8} />
              </NavLink>
            );
          })}
        </nav>
        <div className="rail-bottom">
          <Link to="/profile" className="rail-avatar" title={user ? `${user.last_name} ${user.first_name}` : 'Профиль'}>
            {initials || 'U'}
          </Link>
          <button className="rail-link" onClick={logout} title="Выйти" style={{ background: 'transparent', cursor: 'pointer' }}>
            <LogOut size={20} strokeWidth={1.8} />
          </button>
        </div>
      </aside>

      <aside className={`nav-drawer ${menuOpen ? 'open' : ''}`} aria-hidden={!menuOpen} aria-label="Меню разделов">
        <div className="nav-drawer-head">
          <div className="nav-drawer-brand">
            <div className="nav-drawer-logo"><Hotel size={18} /></div>
            <div>
              <div className="nav-drawer-title">Hotel Reception</div>
              <div className="nav-drawer-sub">Навигация по системе</div>
            </div>
          </div>
          <button className="btn-ghost nav-drawer-close" onClick={() => setMenuOpen(false)} aria-label="Закрыть меню" style={{ padding: 8 }}>
            <X size={18} />
          </button>
        </div>

        <div className="nav-drawer-section">
          <div className="nav-drawer-intro">
            Рабочий экран остался на месте — он просто сдвинулся вправо поверх этого слоя.
            Здесь собраны все разделы с пояснениями: нажмите на нужный, чтобы перейти.
          </div>
          <div className="nav-drawer-section-title">Разделы</div>
          <div className="nav-drawer-links">
            {visible.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) => `nav-drawer-link ${isActive ? 'active' : ''}`}
                  onClick={() => setMenuOpen(false)}
                >
                  <span className="nav-drawer-link-icon"><Icon size={18} /></span>
                  <span className="nav-drawer-link-text">
                    <span className="nav-drawer-link-label">{item.label}</span>
                    <span className="nav-drawer-link-hint">{item.hint}</span>
                  </span>
                </NavLink>
              );
            })}
          </div>
        </div>

        <div className="nav-drawer-footer">
          {user && (
            <Link to="/profile" className="nav-drawer-user" onClick={() => setMenuOpen(false)}>
              <div className="rail-avatar" style={{ width: 36, height: 36 }}>{initials}</div>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 700, fontSize: 13, color: '#f3f6f5' }}>{user.last_name} {user.first_name}</div>
                <div style={{ fontSize: 11, color: '#9fb0ac' }}>{user.role?.name || 'Сотрудник'} · Профиль</div>
              </div>
            </Link>
          )}
          <button className="nav-drawer-logout" onClick={logout}>
            <LogOut size={16} /> Выйти из системы
          </button>
        </div>
      </aside>

      <div
        className={`workspace ${menuOpen ? 'shifted' : ''}`}
        onClick={() => { if (menuOpen) setMenuOpen(false); }}
      >
        <header className="topbar">
          <div className="topbar-left">
            <div className="page-breadcrumb">
              Отель / Ресепшен <strong>{pageTitle}</strong>
            </div>
          </div>
          <div className="searchbox" ref={searchBoxRef}>
            <Search size={15} />
            <input
              ref={inputRef}
              placeholder="Поиск гостя или номера..."
              value={query}
              onChange={(e) => { setQuery(e.target.value); setSearchOpen(true); }}
              onFocus={() => setSearchOpen(true)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && results.length) goToResult(results[0].to);
              }}
            />
            <kbd>Ctrl+K</kbd>
            {searchOpen && results.length > 0 && (
              <div className="search-results">
                {results.map((r, i) => (
                  <button key={i} type="button" className="search-result" onClick={() => goToResult(r.to)}>
                    <span className="search-result-label">{r.label}</span>
                    <span className="search-result-sub">{r.sub}</span>
                  </button>
                ))}
              </div>
            )}
            {searchOpen && query.trim().length >= 2 && results.length === 0 && (
              <div className="search-results search-empty">Ничего не найдено</div>
            )}
          </div>
          <div className="topbar-right">
            {canViewShifts && (
              <Link to="/shifts" className="pill" title="Кто сейчас на смене" style={{ textDecoration: 'none' }}>
                Смена: <strong>{shiftLabel}</strong>
              </Link>
            )}
            {user && (
              <Link to="/profile" className="pill" style={{ textDecoration: 'none' }}>
                <strong>{user.last_name} {user.first_name}</strong>
                <span style={{ marginLeft: 8, color: '#7a8a86' }}>{user.role?.name}</span>
              </Link>
            )}
          </div>
        </header>

        <main className="content">
          <Outlet />
        </main>
      </div>
    </div>
  );
};
