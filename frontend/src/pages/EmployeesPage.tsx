import React, { useEffect, useMemo, useState } from 'react';
import { api } from '../api/client';
import { Modal } from '../components/Modal';
import { useAuth } from '../context/AuthContext';
import { Employee, Role, Skill } from '../types';

type EmpForm = {
  login: string;
  password: string;
  first_name: string;
  last_name: string;
  middle_name: string;
  email: string;
  phone: string;
  role_id: string;
  is_active: boolean;
};

const emptyForm = (): EmpForm => ({
  login: '', password: '', first_name: '', last_name: '', middle_name: '', email: '', phone: '', role_id: '', is_active: true,
});

export const EmployeesPage: React.FC = () => {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('manage_employees');
  const canManageSkills = hasPermission('manage_skills');

  const [employees, setEmployees] = useState<Employee[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [skills, setSkills] = useState<Skill[]>([]);
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Employee | null>(null);
  const [form, setForm] = useState<EmpForm>(emptyForm());
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  // skill assignment
  const [skillToAdd, setSkillToAdd] = useState('');
  const [skillLevel, setSkillLevel] = useState('Средний');

  const load = async () => {
    try {
      const [emps, rs] = await Promise.all([
        api.get<Employee[]>('/api/employees'),
        api.get<Role[]>('/api/roles').catch(() => [] as Role[]),
      ]);
      setEmployees(emps);
      setRoles(rs);
      setSelectedId((prev) => prev && emps.some((e) => e.id === prev) ? prev : (emps[0]?.id ?? null));
    } catch (e: any) {
      setError(e.message || 'Не удалось загрузить сотрудников');
    }
  };
  const loadSkills = async () => {
    try { setSkills(await api.get<Skill[]>('/api/skills')); } catch { /* ignore */ }
  };
  useEffect(() => { load(); loadSkills(); }, []);

  const selected = useMemo(() => employees.find((e) => e.id === selectedId) || null, [employees, selectedId]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return employees;
    return employees.filter((e) =>
      [e.last_name, e.first_name, e.middle_name, e.login, e.email, e.phone, e.role_name]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q))
    );
  }, [employees, query]);

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm());
    setModalOpen(true);
  };

  const openEdit = (emp: Employee) => {
    setEditing(emp);
    setForm({
      login: emp.login,
      password: '',
      first_name: emp.first_name || '',
      last_name: emp.last_name || '',
      middle_name: emp.middle_name || '',
      email: emp.email || '',
      phone: emp.phone || '',
      role_id: String(emp.role_id || ''),
      is_active: emp.is_active,
    });
    setModalOpen(true);
  };

  const saveEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage) return;
    setSaving(true);
    setError('');
    try {
      if (editing) {
        const payload: any = {
          first_name: form.first_name,
          last_name: form.last_name,
          middle_name: form.middle_name || null,
          email: form.email || null,
          phone: form.phone || null,
          role_id: Number(form.role_id),
          is_active: form.is_active,
        };
        if (form.password.trim()) payload.password = form.password;
        await api.put(`/api/employees/${editing.id}`, payload);
      } else {
        await api.post('/api/employees', {
          login: form.login,
          password: form.password,
          first_name: form.first_name,
          last_name: form.last_name,
          middle_name: form.middle_name || null,
          email: form.email || null,
          phone: form.phone || null,
          role_id: Number(form.role_id),
          is_active: form.is_active,
        });
      }
      setModalOpen(false);
      setEditing(null);
      await load();
    } catch (err: any) {
      setError(err.message || 'Ошибка сохранения сотрудника');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (emp: Employee) => {
    if (!canManage) return;
    setError('');
    try {
      await api.put(`/api/employees/${emp.id}`, { is_active: !emp.is_active });
      await load();
    } catch (err: any) { setError(err.message); }
  };

  const assignSkill = async () => {
    if (!selected || !skillToAdd || !canManageSkills) return;
    setError('');
    try {
      await api.post('/api/skills/assign', {
        employee_id: selected.id,
        skill_id: Number(skillToAdd),
        proficiency_level: skillLevel,
      });
      setSkillToAdd('');
      await load();
    } catch (err: any) { setError(err.message || 'Не удалось назначить навык'); }
  };

  const removeSkill = async (employeeSkillId: number) => {
    if (!canManageSkills) return;
    setError('');
    try {
      await api.delete(`/api/skills/assign/${employeeSkillId}`);
      await load();
    } catch (err: any) { setError(err.message || 'Не удалось удалить навык'); }
  };

  const availableSkills = useMemo(() => {
    const owned = new Set((selected?.skills || []).map((s) => s.skill_id));
    return skills.filter((s) => !owned.has(s.id));
  }, [skills, selected]);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Сотрудники</h1>
          <div className="page-sub">Карточка сотрудника, редактирование данных и навыков</div>
        </div>
        <div className="header-actions">
          {canManage && <button className="btn btn-primary" onClick={openCreate}>+ Добавить сотрудника</button>}
        </div>
      </div>

      {error && <div className="notice" style={{ marginBottom: 14 }}>{error}</div>}

      <div className="split">
        <div className="card list-pane">
          <div style={{ padding: '6px 6px 12px' }}>
            <input className="input" placeholder="Поиск по имени, логину, роли..." value={query} onChange={(e) => setQuery(e.target.value)} style={{ width: '100%' }} />
            <div className="card-hint" style={{ marginTop: 8 }}>{filtered.length} сотрудников</div>
          </div>
          <div style={{ maxHeight: 620, overflow: 'auto', paddingRight: 4 }}>
            {filtered.map((e) => (
              <div key={e.id} className={`list-item ${selected?.id === e.id ? 'active' : ''}`} onClick={() => setSelectedId(e.id)}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'flex-start' }}>
                  <div>
                    <div className="list-item-title">{e.last_name} {e.first_name} {e.middle_name || ''}</div>
                    <div className="list-item-sub">{e.role_name || 'Без роли'} · @{e.login}</div>
                  </div>
                  <span className={`badge ${e.is_active ? 'badge-green' : 'badge-gray'}`} style={{ flex: '0 0 auto' }}>
                    {e.is_active ? 'Активен' : 'Откл.'}
                  </span>
                </div>
              </div>
            ))}
            {filtered.length === 0 && <div className="muted" style={{ padding: 12 }}>Ничего не найдено</div>}
          </div>
        </div>

        <div className="card detail-pane">
          {!selected ? (
            <div className="detail-empty">Выберите сотрудника слева</div>
          ) : (
            <>
              <div className="detail-head">
                <div>
                  <div style={{ color: 'var(--muted)', fontSize: 12, marginBottom: 4 }}>Карточка сотрудника</div>
                  <div className="detail-name">{selected.last_name} {selected.first_name} {selected.middle_name || ''}</div>
                  <div style={{ marginTop: 8, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <span className="badge badge-blue">{selected.role_name || 'Без роли'}</span>
                    <span className={`badge ${selected.is_active ? 'badge-green' : 'badge-gray'}`}>{selected.is_active ? 'Активен' : 'Отключён'}</span>
                  </div>
                </div>
                {canManage && (
                  <div className="row-actions">
                    <button className="btn btn-sm" onClick={() => openEdit(selected)}>Редактировать</button>
                    <button className="btn btn-sm" onClick={() => toggleActive(selected)}>
                      {selected.is_active ? 'Отключить' : 'Включить'}
                    </button>
                  </div>
                )}
              </div>

              <div className="detail-grid">
                <div><div className="field-label">Логин</div><div className="field-value">{selected.login}</div></div>
                <div><div className="field-label">Телефон</div><div className="field-value">{selected.phone || '—'}</div></div>
                <div><div className="field-label">Email</div><div className="field-value">{selected.email || '—'}</div></div>
                <div><div className="field-label">ID</div><div className="field-value">#{selected.id}</div></div>
              </div>

              <div className="divider" />
              <div className="section-title">Навыки сотрудника</div>
              <div className="chip-list" style={{ marginBottom: 12 }}>
                {(selected.skills || []).length === 0 && <span className="muted">Навыки не назначены</span>}
                {(selected.skills || []).map((s) => (
                  <span className="chip" key={s.id}>
                    <span>{s.skill_name || `Навык #${s.skill_id}`}</span>
                    <span style={{ color: 'var(--muted)' }}>· {s.proficiency_level}</span>
                    {canManageSkills && (
                      <button title="Убрать навык" onClick={() => removeSkill(s.id)}>×</button>
                    )}
                  </span>
                ))}
              </div>

              {canManageSkills && (
                <div className="mini-form">
                  <div className="form-row">
                    <label>Добавить навык</label>
                    <select className="input input-sm" value={skillToAdd} onChange={(e) => setSkillToAdd(e.target.value)}>
                      <option value="">Выберите навык</option>
                      {availableSkills.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                    </select>
                  </div>
                  <div className="form-row" style={{ maxWidth: 220 }}>
                    <label>Уровень</label>
                    <select className="input input-sm" value={skillLevel} onChange={(e) => setSkillLevel(e.target.value)}>
                      <option value="Базовый">Базовый</option>
                      <option value="Средний">Средний</option>
                      <option value="Продвинутый">Продвинутый</option>
                      <option value="Эксперт">Эксперт</option>
                    </select>
                  </div>
                  <button className="btn btn-sm btn-primary" onClick={assignSkill} disabled={!skillToAdd}>Назначить</button>
                </div>
              )}
              {!canManageSkills && (
                <div className="card-hint">Назначение навыков доступно только пользователям с правом `manage_skills`.</div>
              )}
            </>
          )}
        </div>
      </div>

      <Modal title={editing ? 'Редактирование сотрудника' : 'Новый сотрудник'} open={modalOpen} onClose={() => { setModalOpen(false); setEditing(null); }}>
        <form onSubmit={saveEmployee}>
          {!editing && (
            <div className="form-row">
              <label>Логин</label>
              <input className="input" required value={form.login} onChange={(e) => setForm({ ...form, login: e.target.value })} />
            </div>
          )}
          <div className="form-row">
            <label>{editing ? 'Новый пароль (оставьте пустым, чтобы не менять)' : 'Пароль'}</label>
            <input className="input" type="password" minLength={editing ? undefined : 6} required={!editing} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
          </div>
          <div className="form-row"><label>Фамилия</label><input className="input" required value={form.last_name} onChange={(e) => setForm({ ...form, last_name: e.target.value })} /></div>
          <div className="form-row"><label>Имя</label><input className="input" required value={form.first_name} onChange={(e) => setForm({ ...form, first_name: e.target.value })} /></div>
          <div className="form-row"><label>Отчество</label><input className="input" value={form.middle_name} onChange={(e) => setForm({ ...form, middle_name: e.target.value })} /></div>
          <div className="form-row">
            <label>Роль</label>
            <select className="input" required value={form.role_id} onChange={(e) => setForm({ ...form, role_id: e.target.value })}>
              <option value="">Выберите роль</option>
              {roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </select>
          </div>
          <div className="form-row"><label>Email</label><input className="input" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
          <div className="form-row"><label>Телефон</label><input className="input" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
          <div className="form-row" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <input id="is_active" type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} />
            <label htmlFor="is_active" style={{ margin: 0 }}>Активный сотрудник (может входить в систему)</label>
          </div>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
            <button type="button" className="btn" onClick={() => { setModalOpen(false); setEditing(null); }}>Отмена</button>
            <button className="btn btn-primary" type="submit" disabled={saving}>{saving ? 'Сохранение...' : 'Сохранить'}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
