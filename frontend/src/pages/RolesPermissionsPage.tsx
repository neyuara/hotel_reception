import React, { useEffect, useState } from 'react';
import { api } from '../api/client';
import { Modal } from '../components/Modal';
import { useAuth } from '../context/AuthContext';
import { Employee, Permission, Role } from '../types';

export const RolesPermissionsPage: React.FC = () => {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('manage_roles');
  const canGrant = hasPermission('grant_permissions');

  const [roles, setRoles] = useState<Role[]>([]);
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [employeePerms, setEmployeePerms] = useState<any[]>([]);

  const [roleModal, setRoleModal] = useState(false);
  const [editingRole, setEditingRole] = useState<Role | null>(null);
  const [roleForm, setRoleForm] = useState({ name: '', description: '', permission_ids: [] as number[] });

  const [permModal, setPermModal] = useState(false);
  const [permForm, setPermForm] = useState({ name: '', description: '' });

  const [grantModal, setGrantModal] = useState(false);
  const [grantForm, setGrantForm] = useState({ employee_id: '', permission_id: '', expires_at: '' });

  const [error, setError] = useState('');

  const load = async () => {
    try {
      const [r, p, e, ep] = await Promise.all([
        api.get<Role[]>('/api/roles'),
        api.get<Permission[]>('/api/permissions'),
        api.get<Employee[]>('/api/employees').catch(() => [] as Employee[]),
        canGrant ? api.get<any[]>('/api/employee-permissions').catch(() => [] as any[]) : Promise.resolve([] as any[]),
      ]);
      setRoles(r); setPermissions(p); setEmployees(e); setEmployeePerms(ep);
    } catch (err: any) { setError(err.message); }
  };
  useEffect(() => { load(); }, []);

  const togglePerm = (id: number) => setRoleForm((f) => ({
    ...f,
    permission_ids: f.permission_ids.includes(id) ? f.permission_ids.filter((x) => x !== id) : [...f.permission_ids, id],
  }));

  const openRoleCreate = () => { setEditingRole(null); setRoleForm({ name: '', description: '', permission_ids: [] }); setRoleModal(true); };
  const openRoleEdit = (r: Role) => { setEditingRole(r); setRoleForm({ name: r.name, description: r.description || '', permission_ids: r.permissions.map((p) => p.id) }); setRoleModal(true); };

  const saveRole = async (e: React.FormEvent) => {
    e.preventDefault(); setError('');
    try {
      if (editingRole) await api.put(`/api/roles/${editingRole.id}`, roleForm);
      else await api.post('/api/roles', roleForm);
      setRoleModal(false); setEditingRole(null); await load();
    } catch (err: any) { setError(err.message); }
  };

  const savePerm = async (e: React.FormEvent) => {
    e.preventDefault(); setError('');
    try { await api.post('/api/permissions', permForm); setPermModal(false); setPermForm({ name: '', description: '' }); await load(); }
    catch (err: any) { setError(err.message); }
  };

  const grant = async (e: React.FormEvent) => {
    e.preventDefault(); setError('');
    try {
      await api.post('/api/employee-permissions', {
        employee_id: Number(grantForm.employee_id),
        permission_id: Number(grantForm.permission_id),
        expires_at: grantForm.expires_at ? new Date(grantForm.expires_at).toISOString() : null,
      });
      setGrantModal(false); setGrantForm({ employee_id: '', permission_id: '', expires_at: '' }); await load();
    } catch (err: any) { setError(err.message); }
  };

  const revoke = async (id: number) => {
    setError('');
    try { await api.post(`/api/employee-permissions/${id}/revoke`); await load(); } catch (err: any) { setError(err.message); }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Роли и разрешения</h1>
          <div className="page-sub">Роли, права и индивидуальные разрешения сотрудников</div>
        </div>
        <div className="header-actions">
          {canManage && <button className="btn" onClick={() => setPermModal(true)}>+ Разрешение</button>}
          {canGrant && <button className="btn" onClick={() => setGrantModal(true)}>+ Выдать право</button>}
          {canManage && <button className="btn btn-primary" onClick={openRoleCreate}>+ Роль</button>}
        </div>
      </div>
      {error && <div className="notice" style={{ marginBottom: 14 }}>{error}</div>}

      <div className="grid-2" style={{ marginBottom: 16 }}>
        {roles.map((r) => (
          <div className="card card-pad" key={r.id}>
            <div className="card-head">
              <div>
                <div className="card-title" style={{ fontSize: 16 }}>{r.name}</div>
                <div className="card-hint">{r.description || 'Описание не указано'}</div>
              </div>
              {canManage && <button className="btn btn-sm" onClick={() => openRoleEdit(r)}>Изменить</button>}
            </div>
            <div className="chip-list">
              {r.permissions.map((p) => <span key={p.id} className="chip" title={p.description || ''}>{p.name}</span>)}
              {r.permissions.length === 0 && <span className="muted">Нет разрешений</span>}
            </div>
          </div>
        ))}
      </div>

      <div className="card card-pad" style={{ marginBottom: 16 }}>
        <div className="card-head">
          <div>
            <div className="card-title">Все разрешения ({permissions.length})</div>
            <div className="card-hint">Доступные ключи прав в системе</div>
          </div>
        </div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Ключ</th><th>Описание</th></tr></thead>
            <tbody>
              {permissions.map((p) => <tr key={p.id}><td><code>{p.name}</code></td><td className="muted">{p.description || '—'}</td></tr>)}
            </tbody>
          </table>
        </div>
      </div>

      {canGrant && (
        <div className="card card-pad">
          <div className="card-head">
            <div>
              <div className="card-title">Индивидуальные разрешения</div>
              <div className="card-hint">Дополнительные права сотрудникам и их отзыв</div>
            </div>
          </div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>ID</th><th>Сотрудник</th><th>Разрешение</th><th>Выдано</th><th>Действует до</th><th>Статус</th><th></th></tr></thead>
              <tbody>
                {employeePerms.map((ep) => (
                  <tr key={ep.id}>
                    <td>#{ep.id}</td>
                    <td>{employees.find((e) => e.id === ep.employee_id)?.login || `#${ep.employee_id}`}</td>
                    <td><code>{ep.permission_name}</code></td>
                    <td>{new Date(ep.granted_at).toLocaleDateString('ru-RU')}</td>
                    <td>{ep.expires_at ? new Date(ep.expires_at).toLocaleDateString('ru-RU') : 'Бессрочно'}</td>
                    <td><span className={`badge ${ep.is_active ? 'badge-green' : 'badge-gray'}`}>{ep.is_active ? 'Активно' : 'Отозвано'}</span></td>
                    <td>{ep.is_active && <button className="btn btn-sm" onClick={() => revoke(ep.id)}>Отозвать</button>}</td>
                  </tr>
                ))}
                {employeePerms.length === 0 && <tr><td colSpan={7} className="muted">Индивидуальных разрешений нет</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal title={editingRole ? 'Редактирование роли' : 'Новая роль'} open={roleModal} onClose={() => { setRoleModal(false); setEditingRole(null); }}>
        <form onSubmit={saveRole}>
          <div className="form-row"><label>Название</label><input className="input" required value={roleForm.name} onChange={(e) => setRoleForm({ ...roleForm, name: e.target.value })} /></div>
          <div className="form-row"><label>Описание</label><input className="input" value={roleForm.description} onChange={(e) => setRoleForm({ ...roleForm, description: e.target.value })} /></div>
          <div className="form-row">
            <label>Разрешения</label>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0,1fr))', gap: 8, maxHeight: 260, overflow: 'auto', border: '1px solid var(--line)', borderRadius: 10, padding: 10 }}>
              {permissions.map((p) => (
                <label key={p.id} style={{ display: 'flex', gap: 8, alignItems: 'flex-start', fontSize: 12, color: 'var(--ink)' }}>
                  <input type="checkbox" checked={roleForm.permission_ids.includes(p.id)} onChange={() => togglePerm(p.id)} />
                  <span><code>{p.name}</code><br /><span className="muted">{p.description}</span></span>
                </label>
              ))}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
            <button type="button" className="btn" onClick={() => { setRoleModal(false); setEditingRole(null); }}>Отмена</button>
            <button className="btn btn-primary" type="submit">Сохранить</button>
          </div>
        </form>
      </Modal>

      <Modal title="Новое разрешение" open={permModal} onClose={() => setPermModal(false)}>
        <form onSubmit={savePerm}>
          <div className="form-row"><label>Ключ разрешения</label><input className="input" required placeholder="manage_rooms" value={permForm.name} onChange={(e) => setPermForm({ ...permForm, name: e.target.value })} /></div>
          <div className="form-row"><label>Описание</label><input className="input" value={permForm.description} onChange={(e) => setPermForm({ ...permForm, description: e.target.value })} /></div>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
            <button type="button" className="btn" onClick={() => setPermModal(false)}>Отмена</button>
            <button className="btn btn-primary" type="submit">Создать</button>
          </div>
        </form>
      </Modal>

      <Modal title="Выдать индивидуальное разрешение" open={grantModal} onClose={() => setGrantModal(false)}>
        <form onSubmit={grant}>
          <div className="form-row">
            <label>Сотрудник</label>
            <select className="input" required value={grantForm.employee_id} onChange={(e) => setGrantForm({ ...grantForm, employee_id: e.target.value })}>
              <option value="">Выберите сотрудника</option>
              {employees.map((e) => <option key={e.id} value={e.id}>{e.last_name} {e.first_name} ({e.login})</option>)}
            </select>
          </div>
          <div className="form-row">
            <label>Разрешение</label>
            <select className="input" required value={grantForm.permission_id} onChange={(e) => setGrantForm({ ...grantForm, permission_id: e.target.value })}>
              <option value="">Выберите разрешение</option>
              {permissions.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </div>
          <div className="form-row"><label>Действует до (необязательно)</label><input className="input" type="datetime-local" value={grantForm.expires_at} onChange={(e) => setGrantForm({ ...grantForm, expires_at: e.target.value })} /></div>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
            <button type="button" className="btn" onClick={() => setGrantModal(false)}>Отмена</button>
            <button className="btn btn-primary" type="submit">Выдать</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
