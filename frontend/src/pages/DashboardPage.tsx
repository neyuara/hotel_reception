import React, { useEffect, useState } from 'react';
import { api } from '../api/client';
import { StatusBadge } from '../components/StatusBadge';

export const DashboardPage: React.FC = () => {
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/api/dashboard').then(setData).catch((e) => setError(e.message));
  }, []);

  if (error) return <div className="card">Ошибка: {error}</div>;
  if (!data) return <div className="card">Загрузка панели управления...</div>;

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">Панель управления</h1>
      </div>

      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-label">Всего номеров</div>
          <div className="stat-value">{data.rooms.total}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Свободно</div>
          <div className="stat-value" style={{ color: 'var(--success)' }}>{data.rooms.free}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Занято</div>
          <div className="stat-value" style={{ color: 'var(--primary)' }}>{data.rooms.occupied}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Уборка / Ремонт</div>
          <div className="stat-value" style={{ color: 'var(--warning)' }}>
            {data.rooms.cleaning + data.rooms.maintenance}
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Активных заявок</div>
          <div className="stat-value">{data.pending_notifications.total}</div>
        </div>
      </div>

      <div className="grid-2">
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Предстоящие заселения</h3>
          {data.upcoming_checkins.length === 0 ? (
            <p className="muted">Нет ближайших заселений</p>
          ) : (
            <table>
              <thead><tr><th>Гость</th><th>Номер</th><th>Заезд</th></tr></thead>
              <tbody>
                {data.upcoming_checkins.map((s: any) => (
                  <tr key={s.id}>
                    <td>{s.guest_name}</td>
                    <td>№{s.room_number}</td>
                    <td>{new Date(s.check_in).toLocaleString('ru-RU')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="card">
          <h3 style={{ marginTop: 0 }}>Ближайшие смены</h3>
          {data.shifts.length === 0 ? (
            <p className="muted">Смены не назначены</p>
          ) : (
            <table>
              <thead><tr><th>Сотрудник</th><th>Начало</th><th>Статус</th></tr></thead>
              <tbody>
                {data.shifts.map((sh: any) => (
                  <tr key={sh.id}>
                    <td>{sh.employee_name}</td>
                    <td>{new Date(sh.start_at).toLocaleString('ru-RU')}</td>
                    <td><StatusBadge status={sh.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0 }}>Последние действия (Аудит)</h3>
        <table>
          <thead><tr><th>Время</th><th>Сотрудник</th><th>Действие</th><th>Объект</th></tr></thead>
          <tbody>
            {data.recent_actions.map((a: any) => (
              <tr key={a.id}>
                <td>{new Date(a.created_at).toLocaleString('ru-RU')}</td>
                <td>{a.employee_name}</td>
                <td><b>{a.action}</b></td>
                <td>{a.entity_type} #{a.entity_id ?? '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
