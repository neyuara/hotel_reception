import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client';
import { QuickCheckInModal } from '../components/QuickCheckInModal';
import { useAuth } from '../context/AuthContext';
import { Room, Stay } from '../types';

type DashboardData = {
  rooms: { total: number; free: number; occupied: number; cleaning: number; maintenance: number };
  active_stays_count: number;
  pending_notifications: { shift_swaps: number; temp_access: number; total: number };
  upcoming_checkins: Array<{ id: number; guest_name: string; room_number: string; check_in: string; status: string }>;
  upcoming_checkouts: Array<{ id: number; guest_name: string; room_number: string; check_out: string; status: string }>;
  shifts: Array<{ id: number; employee_name: string; start_at: string; end_at: string; status: string }>;
  recent_actions: Array<{ id: number; employee_name: string; action: string; entity_type: string; entity_id: number | null; created_at: string }>;
};

const roomStatusLabel: Record<string, string> = {
  Free: 'Свободен',
  Occupied: 'Занят',
  Cleaning: 'Уборка',
  Maintenance: 'Ремонт',
};

function fmtTime(v: string) {
  const d = new Date(v);
  return d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
}
function fmtDateTime(v: string) {
  const d = new Date(v);
  return d.toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}

export const DashboardPage: React.FC = () => {
  const { hasPermission } = useAuth();
  const canCheckIn = hasPermission('manage_guests') && hasPermission('manage_stays');
  const [data, setData] = useState<DashboardData | null>(null);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [checkInRoom, setCheckInRoom] = useState<Room | null>(null);
  const [error, setError] = useState('');

  const load = () => {
    api.get<DashboardData>('/api/dashboard').then(setData).catch((e) => setError(e.message));
    api.get<Room[]>('/api/rooms').then(setRooms).catch(() => {});
  };
  useEffect(() => { load(); }, []);

  const todayLine = useMemo(() => {
    if (!data) return [];
    const ins = data.upcoming_checkins.map((s) => ({
      id: `in-${s.id}`,
      time: s.check_in,
      title: s.guest_name,
      meta: `Номер ${s.room_number} · заезд`,
      kind: 'in' as const,
    }));
    const outs = data.upcoming_checkouts.map((s) => ({
      id: `out-${s.id}`,
      time: s.check_out,
      title: s.guest_name,
      meta: `Номер ${s.room_number} · выезд`,
      kind: 'out' as const,
    }));
    return [...ins, ...outs].sort((a, b) => new Date(a.time).getTime() - new Date(b.time).getTime()).slice(0, 8);
  }, [data]);

  if (error) return <div className="card card-pad">Ошибка: {error}</div>;
  if (!data) return <div className="card card-pad muted">Загрузка панели...</div>;

  const occ = data.rooms.total ? Math.round((data.rooms.occupied / data.rooms.total) * 100) : 0;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Панель ресепшена</h1>
          <div className="page-sub">Оперативная обстановка на сегодня · {new Date().toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' })}</div>
        </div>
        <div className="header-actions">
          <button className="btn" onClick={() => window.location.reload()}>Обновить</button>
          <Link className="btn btn-primary" to="/stays">+ Новое проживание</Link>
        </div>
      </div>

      <div className="kpi-grid">
        <div className="card kpi">
          <div className="kpi-label">Свободно номеров</div>
          <div className="kpi-value kpi-accent" style={{ color: 'var(--accent)' }}>{data.rooms.free}</div>
          <div className="kpi-meta">из {data.rooms.total} всего</div>
        </div>
        <div className="card kpi">
          <div className="kpi-label">Занято</div>
          <div className="kpi-value">{data.rooms.occupied}</div>
          <div className="kpi-meta">загрузка {occ}%</div>
        </div>
        <div className="card kpi">
          <div className="kpi-label">Заезды (48ч)</div>
          <div className="kpi-value">{data.upcoming_checkins.length}</div>
          <div className="kpi-meta">ожидают заселения</div>
        </div>
        <div className="card kpi">
          <div className="kpi-label">Выезды (48ч)</div>
          <div className="kpi-value">{data.upcoming_checkouts.length}</div>
          <div className="kpi-meta">плановые выезды</div>
        </div>
        <div className="card kpi kpi-warn">
          <div className="kpi-label">Требуют внимания</div>
          <div className="kpi-value">{data.rooms.cleaning + data.rooms.maintenance + data.pending_notifications.total}</div>
          <div className="kpi-meta">уборка/ремонт/заявки</div>
        </div>
      </div>

      <div className="dash-grid">
        <div className="card card-pad">
          <div className="card-head">
            <div>
              <div className="card-title">Шахматка номеров</div>
              <div className="card-hint">Быстрый обзор статусов · свободный номер можно заселить прямо отсюда</div>
            </div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <span className="status-pill" style={{ background: '#dff1e9', color: '#1f7a57' }}>Свободен</span>
              <span className="status-pill" style={{ background: '#ece7df', color: '#6a6258' }}>Занят</span>
              <span className="status-pill" style={{ background: '#f9efd9', color: '#a86d12' }}>Уборка</span>
              <span className="status-pill" style={{ background: '#f9e6e3', color: '#b4544a' }}>Ремонт</span>
            </div>
          </div>
          <div className="room-board">
            {rooms.map((r) => (
              <div key={r.id} className={`room-tile-wrap ${r.status === 'Free' && canCheckIn ? 'has-action' : ''}`}>
                <Link to="/rooms" className={`room-tile status-${r.status}`} style={{ textDecoration: 'none' }}>
                  <div>
                    <div className="room-tile-num">{r.room_number}</div>
                    <div className="room-tile-type">{r.room_type} · {r.capacity} мест</div>
                  </div>
                  <div>
                    <div className="room-tile-guest">{r.current_guest || (r.status === 'Free' ? 'Готов к заселению' : '—')}</div>
                    <span className="status-pill">{roomStatusLabel[r.status] || r.status}</span>
                  </div>
                </Link>
                {r.status === 'Free' && canCheckIn && (
                  <button className="room-tile-action" onClick={() => setCheckInRoom(r)}>+ Заселить гостя</button>
                )}
              </div>
            ))}
            {rooms.length === 0 && <div className="muted">Нет данных по номерам</div>}
          </div>
        </div>

        <div className="stack">
          <div className="card card-pad">
            <div className="card-head">
              <div>
                <div className="card-title">Сегодня / ближайшее</div>
                <div className="card-hint">Заезды и выезды</div>
              </div>
            </div>
            <div className="timeline">
              {todayLine.length === 0 && <div className="muted">Нет ближайших событий</div>}
              {todayLine.map((item) => (
                <div className="timeline-item" key={item.id}>
                  <div className="timeline-time">{fmtTime(item.time)}</div>
                  <div className="timeline-body">
                    <div className="timeline-title">
                      {item.title}
                      <span className={`tag ${item.kind === 'in' ? 'tag-in' : 'tag-out'}`}>
                        {item.kind === 'in' ? 'Заезд' : 'Выезд'}
                      </span>
                    </div>
                    <div className="timeline-meta">{item.meta}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="card card-pad">
            <div className="card-head">
              <div>
                <div className="card-title">Активные смены</div>
                <div className="card-hint">Кто сейчас на ресепшене</div>
              </div>
            </div>
            <div className="timeline">
              {data.shifts.length === 0 && <div className="muted">Нет активных смен</div>}
              {data.shifts.slice(0, 5).map((sh) => (
                <div className="timeline-item" key={sh.id}>
                  <div className="timeline-time" style={{ color: '#6b7a80' }}>{fmtTime(sh.start_at)}</div>
                  <div className="timeline-body">
                    <div className="timeline-title">{sh.employee_name}</div>
                    <div className="timeline-meta">до {fmtTime(sh.end_at)} · {sh.status === 'active' ? 'на смене' : 'запланирована'}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="card card-pad" style={{ marginTop: 16 }}>
        <div className="card-head">
          <div>
            <div className="card-title">Последние действия</div>
            <div className="card-hint">Журнал аудита (последние записи)</div>
          </div>
          <Link className="btn btn-sm" to="/audit-logs">Весь журнал</Link>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Время</th>
                <th>Сотрудник</th>
                <th>Действие</th>
                <th>Объект</th>
              </tr>
            </thead>
            <tbody>
              {data.recent_actions.map((a) => (
                <tr key={a.id}>
                  <td style={{ color: 'var(--muted)', whiteSpace: 'nowrap' }}>{fmtDateTime(a.created_at)}</td>
                  <td>{a.employee_name}</td>
                  <td><span style={{ fontWeight: 600 }}>{a.action}</span></td>
                  <td style={{ color: 'var(--muted)' }}>{a.entity_type}{a.entity_id ? ` #${a.entity_id}` : ''}</td>
                </tr>
              ))}
              {data.recent_actions.length === 0 && (
                <tr><td colSpan={4} className="muted">Пока нет записей</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <QuickCheckInModal
        room={checkInRoom}
        open={Boolean(checkInRoom)}
        onClose={() => setCheckInRoom(null)}
        onDone={load}
      />
    </div>
  );
};
