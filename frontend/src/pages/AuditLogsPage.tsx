import React, { useEffect, useState } from 'react';
import { api } from '../api/client';
import { AuditLog } from '../types';

export const AuditLogsPage: React.FC = () => {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [action, setAction] = useState('');
  const [entityType, setEntityType] = useState('');
  const [limit, setLimit] = useState(100);
  const [error, setError] = useState('');

  const load = async () => {
    const params = new URLSearchParams();
    if (action.trim()) params.set('action', action.trim());
    if (entityType.trim()) params.set('entity_type', entityType.trim());
    params.set('limit', String(limit));
    try { setLogs(await api.get<AuditLog[]>(`/api/audit-logs?${params}`)); setError(''); } catch (e: any) { setError(e.message); }
  };
  useEffect(() => { load(); }, [action, entityType, limit]);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Журнал аудита</h1>
          <div className="page-sub">История действий пользователей в системе</div>
        </div>
      </div>
      {error && <div className="notice" style={{ marginBottom: 14 }}>{error}</div>}

      <div className="card card-pad" style={{ marginBottom: 16 }}>
        <div className="filters" style={{ marginBottom: 0 }}>
          <input className="input" placeholder="Действие (create, update, check_in...)" value={action} onChange={(e) => setAction(e.target.value)} style={{ minWidth: 260 }} />
          <input className="input" placeholder="Тип объекта (stay, room, employee...)" value={entityType} onChange={(e) => setEntityType(e.target.value)} style={{ minWidth: 240 }} />
          <select className="input input-sm" value={limit} onChange={(e) => setLimit(Number(e.target.value))}>
            <option value={50}>Последние 50</option>
            <option value={100}>Последние 100</option>
            <option value={250}>Последние 250</option>
            <option value={500}>Последние 500</option>
          </select>
        </div>
      </div>

      <div className="card table-wrap">
        <table>
          <thead><tr><th>Время</th><th>Сотрудник</th><th>Действие</th><th>Объект</th><th>IP</th><th>Изменения</th></tr></thead>
          <tbody>
            {logs.map((l) => (
              <tr key={l.id}>
                <td style={{ whiteSpace: 'nowrap' }}>{new Date(l.created_at).toLocaleString('ru-RU')}</td>
                <td>{l.employee_name}</td>
                <td><strong>{l.action}</strong></td>
                <td>{l.entity_type} {l.entity_id ? `#${l.entity_id}` : ''}</td>
                <td className="muted">{l.ip_address || '—'}</td>
                <td style={{ maxWidth: 320, fontSize: 12 }}><code>{l.new_data ? JSON.stringify(l.new_data) : (l.old_data ? JSON.stringify(l.old_data) : '—')}</code></td>
              </tr>
            ))}
            {logs.length === 0 && <tr><td colSpan={6} className="muted">Записей нет</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
};
