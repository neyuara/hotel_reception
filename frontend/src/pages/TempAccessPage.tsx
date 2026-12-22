import React, { useEffect, useState } from 'react';
import { api } from '../api/client';
import { Modal } from '../components/Modal';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { Employee, Permission, TempAccess } from '../types';

function toLocalInput(iso?: string) {
  if (!iso) return '';
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

export const TempAccessPage: React.FC = () => {
  const { hasPermission } = useAuth();
  const canViewEmployees = hasPermission('view_employees');
  const [items, setItems] = useState<TempAccess[]>([]);
  const [perms, setPerms] = useState<Permission[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({ employee_id: '', permission_id: '', reason: '', expires_at: '' });
  const [error, setError] = useState('');

  const load = async () => {
    try {
      const [ta, p, e] = await Promise.all([
        api.get<TempAccess[]>('/api/temporary-access'),
        api.get<Permission[]>('/api/permissions').catch(() => [] as Permission[]),
        canViewEmployees ? api.get<Employee[]>('/api/employees').catch(() => [] as Employee[]) : Promise.resolve([] as Employee[]),
      ]);
      const derived = new Map<number, Employee>();
      e.forEach((emp) => derived.set(emp.id, emp));
      ta.forEach((i) => {
        if (!derived.has(i.employee_id)) derived.set(i.employee_id, {
          id: i.employee_id, login: '', role_id: 0, first_name: '', last_name: i.employee_name || `Сотрудник #${i.employee_id}`, is_active: true, skills: [],
        });
      });
      setItems(ta); setPerms(p); setEmployees([...derived.values()].sort((a, b) => a.last_name.localeCompare(b.last_name, 'ru')));
    } catch (err: any) { setError(err.message); }
  };
  useEffect(() => { load(); }, [canViewEmployees]);

  const openCreate = () => {
    const tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate() + 1); tomorrow.setHours(18,0,0,0);
    setForm({ employee_id: '', permission_id: '', reason: '', expires_at: toLocalInput(tomorrow.toISOString()) });
    setModalOpen(true);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault(); setError('');
    try {
      await api.post('/api/temporary-access', {
        employee_id: form.employee_id ? Number(form.employee_id) : null,
        permission_id: Number(form.permission_id),
        reason: form.reason,
        expires_at: new Date(form.expires_at).toISOString(),
      });
      setModalOpen(false); await load();
    } catch (err: any) { setError(err.message); }
  };

  const act = async (id: number, action: 'approve' | 'reject') => {
    setError('');
    try { await api.post(`/api/temporary-access/${id}/${action}`); await load(); } catch (err: any) { setError(err.message); }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Временные доступы</h1>
          <div className="page-sub">Заявки на разовое повышение прав с сроком действия</div>
        </div>
        {hasPermission('request_temp_access') && <button className="btn btn-primary" onClick={openCreate}>+ Запросить доступ</button>}
      </div>
      {error && <div className="notice" style={{ marginBottom: 14 }}>{error}</div>}
      <div className="card table-wrap">
        <table>
          <thead><tr><th>ID</th><th>Сотрудник</th><th>Разрешение</th><th>Причина</th><th>Действует до</th><th>Статус</th><th>Действия</th></tr></thead>
          <tbody>
            {items.map((i) => (
              <tr key={i.id}>
                <td>#{i.id}</td>
                <td>{i.employee_name}</td>
                <td><code>{i.permission_name}</code></td>
                <td>{i.reason}</td>
                <td>{new Date(i.expires_at).toLocaleString('ru-RU')}</td>
                <td><StatusBadge status={i.status} /></td>
                <td className="flex-gap">
                  {hasPermission('approve_temp_access') && i.status === 'pending' && (
                    <>
                      <button className="btn btn-sm btn-success" onClick={() => act(i.id, 'approve')}>Одобрить</button>
                      <button className="btn btn-sm btn-danger" onClick={() => act(i.id, 'reject')}>Отклонить</button>
                    </>
                  )}
                </td>
              </tr>
            ))}
            {items.length === 0 && <tr><td colSpan={7} className="muted">Заявок нет</td></tr>}
          </tbody>
        </table>
      </div>

      <Modal title="Запрос временного доступа" open={modalOpen} onClose={() => setModalOpen(false)}>
        <form onSubmit={handleCreate}>
          <div className="form-row">
            <label>Сотрудник (по умолчанию вы)</label>
            <select className="input" value={form.employee_id} onChange={(e) => setForm({ ...form, employee_id: e.target.value })}>
              <option value="">Я (текущий пользователь)</option>
              {employees.map((e) => <option key={e.id} value={e.id}>{e.last_name} {e.first_name}</option>)}
            </select>
          </div>
          <div className="form-row">
            <label>Разрешение</label>
            <select className="input" required value={form.permission_id} onChange={(e) => setForm({ ...form, permission_id: e.target.value })}>
              <option value="">Выберите разрешение</option>
              {perms.map((p) => <option key={p.id} value={p.id}>{p.name} — {p.description || ''}</option>)}
            </select>
          </div>
          <div className="form-row"><label>Причина</label><textarea className="input" required value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} /></div>
          <div className="form-row"><label>Действует до</label><input className="input" type="datetime-local" required value={form.expires_at} onChange={(e) => setForm({ ...form, expires_at: e.target.value })} /></div>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
            <button type="button" className="btn" onClick={() => setModalOpen(false)}>Отмена</button>
            <button className="btn btn-primary" type="submit">Отправить запрос</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
