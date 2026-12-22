import React, { useEffect, useState } from 'react';
import { api } from '../api/client';
import { Modal } from '../components/Modal';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { Permission, TempAccess } from '../types';

export const TempAccessPage: React.FC = () => {
  const { hasPermission } = useAuth();
  const [items, setItems] = useState<TempAccess[]>([]);
  const [perms, setPerms] = useState<Permission[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({ permission_id: '', reason: '', expires_at: '' });

  const load = () => {
    api.get<TempAccess[]>('/api/temporary-access').then(setItems);
    api.get<Permission[]>('/api/permissions').then(setPerms).catch(() => {});
  };
  useEffect(() => { load(); }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.post('/api/temporary-access', {
      permission_id: Number(form.permission_id),
      reason: form.reason,
      expires_at: new Date(form.expires_at).toISOString(),
    });
    setModalOpen(false);
    load();
  };

  const act = async (id: number, action: 'approve' | 'reject') => {
    await api.post(`/api/temporary-access/${id}/${action}`);
    load();
  };

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">Временный доступ</h1>
        {hasPermission('request_temp_access') && (
          <button className="btn btn-primary" onClick={() => setModalOpen(true)}>+ Запросить доступ</button>
        )}
      </div>
      <div className="card table-wrap">
        <table>
          <thead><tr><th>Сотрудник</th><th>Разрешение</th><th>Причина</th><th>Срок до</th><th>Статус</th><th>Действия</th></tr></thead>
          <tbody>
            {items.map((i) => (
              <tr key={i.id}>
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
          </tbody>
        </table>
      </div>
      <Modal title="Запрос временного доступа" open={modalOpen} onClose={() => setModalOpen(false)}>
        <form onSubmit={handleCreate}>
          <div className="form-row">
            <label>Разрешение</label>
            <select required value={form.permission_id} onChange={(e) => setForm({ ...form, permission_id: e.target.value })}>
              <option value="">Выберите разрешение</option>
              {perms.map((p) => <option key={p.id} value={p.id}>{p.name} — {p.description}</option>)}
            </select>
          </div>
          <div className="form-row"><label>Причина</label><textarea required value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} /></div>
          <div className="form-row"><label>Действует до</label><input className="input" type="datetime-local" required value={form.expires_at} onChange={(e) => setForm({ ...form, expires_at: e.target.value })} /></div>
          <button className="btn btn-primary" type="submit">Отправить запрос</button>
        </form>
      </Modal>
    </div>
  );
};
