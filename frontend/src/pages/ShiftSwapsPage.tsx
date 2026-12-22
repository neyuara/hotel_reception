import React, { useEffect, useState } from 'react';
import { api } from '../api/client';
import { Modal } from '../components/Modal';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { Employee, Shift, ShiftSwap } from '../types';

export const ShiftSwapsPage: React.FC = () => {
  const { user, hasPermission } = useAuth();
  const canViewEmployees = hasPermission('view_employees');
  const [swaps, setSwaps] = useState<ShiftSwap[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({ target_employee_id: '', proposed_shift_id: '', requested_shift_id: '', mutual: true });
  const [error, setError] = useState('');

  const load = async () => {
    try {
      const [sw, emps, sh] = await Promise.all([
        api.get<ShiftSwap[]>('/api/shift-swaps'),
        canViewEmployees ? api.get<Employee[]>('/api/employees').catch(() => [] as Employee[]) : Promise.resolve([] as Employee[]),
        api.get<Shift[]>('/api/shifts').catch(() => [] as Shift[]),
      ]);
      const derived = new Map<number, Employee>();
      emps.forEach((e) => derived.set(e.id, e));
      sw.forEach((s) => {
        if (!derived.has(s.requester_id)) derived.set(s.requester_id, {
          id: s.requester_id, login: '', role_id: 0, first_name: '', last_name: s.requester_name || `Сотрудник #${s.requester_id}`, is_active: true, skills: [],
        });
        if (!derived.has(s.target_employee_id)) derived.set(s.target_employee_id, {
          id: s.target_employee_id, login: '', role_id: 0, first_name: '', last_name: s.target_employee_name || `Сотрудник #${s.target_employee_id}`, is_active: true, skills: [],
        });
      });
      sh.forEach((s) => {
        if (!derived.has(s.employee_id)) derived.set(s.employee_id, {
          id: s.employee_id, login: '', role_id: 0, first_name: '', last_name: s.employee_name || `Сотрудник #${s.employee_id}`, is_active: true, skills: [],
        });
      });
      setSwaps(sw); setEmployees([...derived.values()].sort((a, b) => a.last_name.localeCompare(b.last_name, 'ru'))); setShifts(sh);
    } catch (e: any) { setError(e.message); }
  };
  useEffect(() => { load(); }, [canViewEmployees]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault(); setError('');
    try {
      await api.post('/api/shift-swaps', {
        target_employee_id: Number(form.target_employee_id),
        proposed_shift_id: Number(form.proposed_shift_id),
        requested_shift_id: form.requested_shift_id ? Number(form.requested_shift_id) : null,
        mutual: form.mutual,
      });
      setModalOpen(false);
      await load();
    } catch (err: any) { setError(err.message); }
  };

  const act = async (id: number, action: 'approve' | 'reject') => {
    setError('');
    try { await api.post(`/api/shift-swaps/${id}/${action}`); await load(); } catch (err: any) { setError(err.message); }
  };

  const shiftLabel = (id: number) => {
    const sh = shifts.find((x) => x.id === id);
    if (!sh) return `#${id}`;
    const e = employees.find((x) => x.id === sh.employee_id);
    return `#${id} · ${e ? `${e.last_name} ${e.first_name}` : ''} · ${new Date(sh.start_at).toLocaleString('ru-RU')}`;
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Обмен сменами</h1>
          <div className="page-sub">Заявки на передачу или обмен смен между сотрудниками</div>
        </div>
        <button className="btn btn-primary" onClick={() => setModalOpen(true)}>+ Создать заявку</button>
      </div>
      {error && <div className="notice" style={{ marginBottom: 14 }}>{error}</div>}
      <div className="card table-wrap">
        <table>
          <thead><tr><th>ID</th><th>От кого</th><th>Кому</th><th>Передаётся смена</th><th>Взамен</th><th>Статус</th><th>Действия</th></tr></thead>
          <tbody>
            {swaps.map((s) => (
              <tr key={s.id}>
                <td>#{s.id}</td>
                <td>{s.requester_name}</td>
                <td>{s.target_employee_name}</td>
                <td>{shiftLabel(s.proposed_shift_id)}</td>
                <td>{s.mutual && s.requested_shift_id ? shiftLabel(s.requested_shift_id) : (s.mutual ? 'Взаимный обмен' : 'Передача')}</td>
                <td><StatusBadge status={s.status} /></td>
                <td className="flex-gap">
                  {s.status === 'pending' && (
                    <>
                      <button className="btn btn-sm btn-success" onClick={() => act(s.id, 'approve')}>Одобрить</button>
                      <button className="btn btn-sm btn-danger" onClick={() => act(s.id, 'reject')}>Отклонить</button>
                    </>
                  )}
                </td>
              </tr>
            ))}
            {swaps.length === 0 && <tr><td colSpan={7} className="muted">Заявок на обмен пока нет</td></tr>}
          </tbody>
        </table>
      </div>

      <Modal title="Новая заявка на обмен" open={modalOpen} onClose={() => setModalOpen(false)}>
        <form onSubmit={handleCreate}>
          <div className="form-row">
            <label>Сотрудник, которому передаём смену</label>
            <select className="input" required value={form.target_employee_id} onChange={(e) => setForm({ ...form, target_employee_id: e.target.value })}>
              <option value="">Выберите сотрудника</option>
              {employees.filter((e) => e.id !== user?.id).map((e) => <option key={e.id} value={e.id}>{e.last_name} {e.first_name}</option>)}
            </select>
          </div>
          <div className="form-row">
            <label>Смена, которую передаём</label>
            <select className="input" required value={form.proposed_shift_id} onChange={(e) => setForm({ ...form, proposed_shift_id: e.target.value })}>
              <option value="">Выберите смену</option>
              {shifts.filter((sh) => sh.employee_id === user?.id).map((sh) => <option key={sh.id} value={sh.id}>{shiftLabel(sh.id)}</option>)}
            </select>
          </div>
          <div className="form-row" style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            <input id="mutual" type="checkbox" checked={form.mutual} onChange={(e) => setForm({ ...form, mutual: e.target.checked })} />
            <label htmlFor="mutual" style={{ margin: 0 }}>Взаимный обмен (нужно выбрать смену взамен)</label>
          </div>
          {form.mutual && (
            <div className="form-row">
              <label>Смена взамен</label>
              <select className="input" required value={form.requested_shift_id} onChange={(e) => setForm({ ...form, requested_shift_id: e.target.value })}>
                <option value="">Выберите смену взамен</option>
                {shifts.filter((sh) => String(sh.employee_id) === form.target_employee_id).map((sh) => <option key={sh.id} value={sh.id}>{shiftLabel(sh.id)}</option>)}
              </select>
            </div>
          )}
          <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
            <button type="button" className="btn" onClick={() => setModalOpen(false)}>Отмена</button>
            <button className="btn btn-primary" type="submit">Отправить заявку</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
