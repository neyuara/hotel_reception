import React, { useEffect, useState } from 'react';
import { api } from '../api/client';
import { Modal } from '../components/Modal';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { Employee, Shift } from '../types';

export const ShiftsPage: React.FC = () => {
  const { hasPermission } = useAuth();
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({ employee_id: '', start_at: '', end_at: '', status: 'scheduled' });

  const load = () => {
    api.get<Shift[]>('/api/shifts').then(setShifts);
    api.get<Employee[]>('/api/employees').then(setEmployees).catch(() => {});
  };
  useEffect(() => { load(); }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.post('/api/shifts', {
      employee_id: Number(form.employee_id),
      start_at: new Date(form.start_at).toISOString(),
      end_at: new Date(form.end_at).toISOString(),
      status: form.status,
    });
    setModalOpen(false);
    load();
  };

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">Расписание смен</h1>
        {hasPermission('manage_shifts') && (
          <button className="btn btn-primary" onClick={() => setModalOpen(true)}>+ Назначить смену</button>
        )}
      </div>
      <div className="card table-wrap">
        <table>
          <thead><tr><th>ID</th><th>Сотрудник</th><th>Начало</th><th>Окончание</th><th>Статус</th></tr></thead>
          <tbody>
            {shifts.map((sh) => (
              <tr key={sh.id}>
                <td>#{sh.id}</td>
                <td><b>{sh.employee_name}</b></td>
                <td>{new Date(sh.start_at).toLocaleString('ru-RU')}</td>
                <td>{new Date(sh.end_at).toLocaleString('ru-RU')}</td>
                <td><StatusBadge status={sh.status} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Modal title="Новая смена" open={modalOpen} onClose={() => setModalOpen(false)}>
        <form onSubmit={handleCreate}>
          <div className="form-row">
            <label>Сотрудник</label>
            <select required value={form.employee_id} onChange={(e) => setForm({ ...form, employee_id: e.target.value })}>
              <option value="">Выберите сотрудника</option>
              {employees.map((e) => <option key={e.id} value={e.id}>{e.last_name} {e.first_name}</option>)}
            </select>
          </div>
          <div className="form-row"><label>Начало</label><input className="input" type="datetime-local" required value={form.start_at} onChange={(e) => setForm({ ...form, start_at: e.target.value })} /></div>
          <div className="form-row"><label>Окончание</label><input className="input" type="datetime-local" required value={form.end_at} onChange={(e) => setForm({ ...form, end_at: e.target.value })} /></div>
          <button className="btn btn-primary" type="submit">Сохранить</button>
        </form>
      </Modal>
    </div>
  );
};
