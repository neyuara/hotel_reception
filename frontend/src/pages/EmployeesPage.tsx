import React, { useEffect, useState } from 'react';
import { api } from '../api/client';
import { Modal } from '../components/Modal';
import { useAuth } from '../context/AuthContext';
import { Employee, Role } from '../types';

export const EmployeesPage: React.FC = () => {
  const { hasPermission } = useAuth();
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    login: '', password: '', first_name: '', last_name: '', email: '', phone: '', role_id: ''
  });

  const load = () => {
    api.get<Employee[]>('/api/employees').then(setEmployees);
    api.get<Role[]>('/api/roles').then(setRoles).catch(() => {});
  };
  useEffect(() => { load(); }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.post('/api/employees', { ...form, role_id: Number(form.role_id) });
    setModalOpen(false);
    setForm({ login: '', password: '', first_name: '', last_name: '', email: '', phone: '', role_id: '' });
    load();
  };

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">Сотрудники</h1>
        {hasPermission('manage_employees') && (
          <button className="btn btn-primary" onClick={() => setModalOpen(true)}>+ Добавить сотрудника</button>
        )}
      </div>
      <div className="card table-wrap">
        <table>
          <thead><tr><th>ФИО</th><th>Логин</th><th>Роль</th><th>Контакты</th><th>Навыки</th><th>Статус</th></tr></thead>
          <tbody>
            {employees.map((e) => (
              <tr key={e.id}>
                <td><b>{e.last_name} {e.first_name}</b></td>
                <td>{e.login}</td>
                <td><span className="badge badge-blue">{e.role_name}</span></td>
                <td className="muted">{e.phone || e.email || '—'}</td>
                <td>{e.skills.map((s) => `${s.skill_name} (${s.proficiency_level})`).join(', ') || '—'}</td>
                <td><span className={`badge ${e.is_active ? 'badge-green' : 'badge-red'}`}>{e.is_active ? 'Активен' : 'Отключён'}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Modal title="Новый сотрудник" open={modalOpen} onClose={() => setModalOpen(false)}>
        <form onSubmit={handleCreate}>
          <div className="form-row"><label>Логин</label><input className="input" required value={form.login} onChange={(e) => setForm({ ...form, login: e.target.value })} /></div>
          <div className="form-row"><label>Пароль</label><input className="input" type="password" required minLength={6} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></div>
          <div className="form-row"><label>Фамилия</label><input className="input" required value={form.last_name} onChange={(e) => setForm({ ...form, last_name: e.target.value })} /></div>
          <div className="form-row"><label>Имя</label><input className="input" required value={form.first_name} onChange={(e) => setForm({ ...form, first_name: e.target.value })} /></div>
          <div className="form-row">
            <label>Роль</label>
            <select required value={form.role_id} onChange={(e) => setForm({ ...form, role_id: e.target.value })}>
              <option value="">Выберите роль</option>
              {roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </select>
          </div>
          <div className="form-row"><label>Телефон</label><input className="input" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
          <button className="btn btn-primary" type="submit">Создать</button>
        </form>
      </Modal>
    </div>
  );
};
