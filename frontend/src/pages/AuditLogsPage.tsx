import React, { useEffect, useState } from 'react';
import { api } from '../api/client';
import { AuditLog } from '../types';

export const AuditLogsPage: React.FC = () => {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [action, setAction] = useState('');

  const load = (act = action) => {
    const qs = act ? `?action=${encodeURIComponent(act)}` : '';
    api.get<AuditLog[]>(`/api/audit-logs${qs}`).then(setLogs);
  };
  useEffect(() => { load(); }, []);

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">Журнал аудита</h1>
        <input
          className="input"
          style={{ width: 240 }}
          placeholder="Фильтр по действию (login, create...)"
          value={action}
          onChange={(e) => { setAction(e.target.value); load(e.target.value); }}
        />
      </div>
      <div className="card table-wrap">
        <table>
          <thead><tr><th>Дата и время</th><th>Сотрудник</th><th>Действие</th><th>Сущность</th><th>IP</th><th>Изменения</th></tr></thead>
          <tbody>
            {logs.map((l) => (
              <tr key={l.id}>
                <td>{new Date(l.created_at).toLocaleString('ru-RU')}</td>
                <td>{l.employee_name}</td>
                <td><b>{l.action}</b></td>
                <td>{l.entity_type} #{l.entity_id ?? '—'}</td>
                <td className="muted">{l.ip_address || '—'}</td>
                <td style={{ maxWidth: 280, fontSize: 12 }}><code>{l.new_data ? JSON.stringify(l.new_data) : '—'}</code></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
