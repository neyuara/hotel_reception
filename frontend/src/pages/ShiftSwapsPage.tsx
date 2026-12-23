import React, { useEffect, useMemo, useState } from 'react';
import { api } from '../api/client';
import { Modal } from '../components/Modal';
import { ShiftTimeline } from '../components/ShiftTimeline';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { Employee, Shift, ShiftSwap } from '../types';

function startOfDay(d: Date) { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; }
function addDays(d: Date, n: number) { const x = new Date(d); x.setDate(x.getDate() + n); return x; }
function inputDate(d: Date) {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
function fmtDay(d: Date) { return d.toLocaleDateString('ru-RU', { weekday: 'short', day: 'numeric', month: 'long' }); }

type SwapForm = { target_employee_id: string; proposed_shift_id: string; requested_shift_id: string; mutual: boolean };
const emptyForm = (): SwapForm => ({ target_employee_id: '', proposed_shift_id: '', requested_shift_id: '', mutual: true });

export const ShiftSwapsPage: React.FC = () => {
  const { user, hasPermission } = useAuth();
  const canViewEmployees = hasPermission('view_employees');
  const [swaps, setSwaps] = useState<ShiftSwap[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<SwapForm>(emptyForm());
  const [pageDay, setPageDay] = useState<Date>(() => startOfDay(new Date()));
  const [modalDay, setModalDay] = useState<Date>(() => startOfDay(new Date()));
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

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

  const timelineEmployees = useMemo(() => {
    const list = [...employees];
    if (user && !list.some((e) => e.id === user.id)) {
      list.unshift({
        id: user.id, login: user.login, role_id: user.role_id,
        first_name: user.first_name, last_name: user.last_name, middle_name: user.middle_name,
        is_active: true, skills: [],
      });
    }
    return list;
  }, [employees, user]);

  const myShifts = useMemo(() => shifts.filter((s) => s.employee_id === user?.id), [shifts, user]);

  const selectedIds = useMemo(() => {
    const ids: number[] = [];
    if (form.proposed_shift_id) ids.push(Number(form.proposed_shift_id));
    if (form.mutual && form.requested_shift_id) ids.push(Number(form.requested_shift_id));
    return ids;
  }, [form.proposed_shift_id, form.requested_shift_id, form.mutual]);

  const openCreate = (preset?: Partial<SwapForm>) => {
    setForm({ ...emptyForm(), ...preset });
    setModalDay(startOfDay(new Date()));
    setError('');
    setModalOpen(true);
  };

  /** Click on a timeline bar: own shift becomes "proposed", colleague's shift becomes "requested" + target */
  const pickShift = (sh: Shift) => {
    if (sh.employee_id === user?.id) {
      setForm((f) => ({ ...f, proposed_shift_id: String(sh.id) }));
    } else {
      setForm((f) => ({
        ...f,
        target_employee_id: String(sh.employee_id),
        requested_shift_id: String(sh.id),
        mutual: true,
        // reset requested if it pointed to another employee before
      }));
    }
  };

  const openFromPageTimeline = (sh: Shift) => {
    if (sh.employee_id === user?.id) openCreate({ proposed_shift_id: String(sh.id) });
    else openCreate({ target_employee_id: String(sh.employee_id), requested_shift_id: String(sh.id), mutual: true });
  };

  const handlePickInModal = (sh: Shift) => {
    if (sh.employee_id === user?.id) {
      setForm((f) => ({ ...f, proposed_shift_id: String(sh.id) }));
    } else {
      // picking another employee's shift sets them as target and their shift as requested
      setForm((f) => ({
        ...f,
        target_employee_id: String(sh.employee_id),
        requested_shift_id: String(sh.id),
        mutual: true,
      }));
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault(); setError('');
    if (!form.proposed_shift_id) { setError('Выберите смену, которую передаёте (свою смену)'); return; }
    if (!form.target_employee_id) { setError('Выберите сотрудника, которому передаёте смену'); return; }
    if (form.mutual && !form.requested_shift_id) { setError('Для взаимного обмена выберите смену взамен'); return; }
    setSaving(true);
    try {
      await api.post('/api/shift-swaps', {
        target_employee_id: Number(form.target_employee_id),
        proposed_shift_id: Number(form.proposed_shift_id),
        requested_shift_id: form.mutual && form.requested_shift_id ? Number(form.requested_shift_id) : null,
        mutual: form.mutual,
      });
      setModalOpen(false);
      await load();
    } catch (err: any) { setError(err.message); }
    finally { setSaving(false); }
  };

  const act = async (id: number, action: 'approve' | 'reject') => {
    setError('');
    try { await api.post(`/api/shift-swaps/${id}/${action}`); await load(); } catch (err: any) { setError(err.message); }
  };

  const shiftLabel = (id: number) => {
    const sh = shifts.find((x) => x.id === id);
    if (!sh) return `#${id}`;
    const e = timelineEmployees.find((x) => x.id === sh.employee_id);
    return `#${id} · ${e ? `${e.last_name} ${e.first_name}` : ''} · ${new Date(sh.start_at).toLocaleString('ru-RU')}`;
  };

  const targetEmployee = timelineEmployees.find((e) => String(e.id) === form.target_employee_id);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Обмен сменами</h1>
          <div className="page-sub">Заявки на передачу или обмен смен между сотрудниками</div>
        </div>
        <div className="header-actions">
          <button className="btn btn-primary" onClick={() => openCreate()} disabled={myShifts.length === 0}
            title={myShifts.length === 0 ? 'У вас пока нет смен, которые можно передать' : undefined}>
            + Создать заявку
          </button>
        </div>
      </div>
      {error && <div className="notice" style={{ marginBottom: 14 }}>{error}</div>}

      <div className="card card-pad" style={{ marginBottom: 16 }}>
        <div className="card-head">
          <div>
            <div className="card-title">Лента смен · выберите смену прямо здесь</div>
            <div className="card-hint">Клик по своей смене — предложить её передать · клик по смене коллеги — попросить её взамен</div>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <button className="btn btn-sm" onClick={() => setPageDay(addDays(pageDay, -1))}>← День</button>
            <input className="input input-sm" type="date" value={inputDate(pageDay)}
              onChange={(e) => e.target.value && setPageDay(startOfDay(new Date(e.target.value + 'T00:00:00')))} />
            <button className="btn btn-sm" onClick={() => setPageDay(addDays(pageDay, 1))}>День →</button>
            <button className="btn btn-sm" onClick={() => setPageDay(startOfDay(new Date()))}>Сегодня</button>
          </div>
        </div>
        <div className="card-hint" style={{ marginBottom: 10 }}>{fmtDay(pageDay)}</div>
        <ShiftTimeline
          date={pageDay}
          employees={timelineEmployees}
          shifts={shifts}
          onSelectShift={() => {}}
          selectMode
          onPickShift={openFromPageTimeline}
        />
      </div>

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

      <Modal title="Новая заявка на обмен" open={modalOpen} onClose={() => setModalOpen(false)} wide>
        <form onSubmit={handleCreate}>
          <div className="form-grid-2">
            <div className="form-row">
              <label>Кому передаём смену</label>
              <select className="input" required value={form.target_employee_id}
                onChange={(e) => {
                  const tid = e.target.value;
                  setForm((f) => ({
                    ...f,
                    target_employee_id: tid,
                    requested_shift_id: f.requested_shift_id && shifts.find((s) => s.id === Number(f.requested_shift_id))?.employee_id === Number(tid) ? f.requested_shift_id : '',
                  }));
                }}>
                <option value="">Выберите сотрудника</option>
                {timelineEmployees.filter((e) => e.id !== user?.id).map((e) => <option key={e.id} value={e.id}>{e.last_name} {e.first_name}</option>)}
              </select>
            </div>
            <div className="form-row">
              <label>Передаваемая смена (моя)</label>
              <select className="input" required value={form.proposed_shift_id} onChange={(e) => setForm({ ...form, proposed_shift_id: e.target.value })}>
                <option value="">Выберите смену</option>
                {myShifts.map((sh) => <option key={sh.id} value={sh.id}>{shiftLabel(sh.id)}</option>)}
              </select>
            </div>
          </div>

          <div className="form-row" style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            <input id="mutual" type="checkbox" checked={form.mutual} onChange={(e) => setForm({ ...form, mutual: e.target.checked, requested_shift_id: e.target.checked ? form.requested_shift_id : '' })} />
            <label htmlFor="mutual" style={{ margin: 0 }}>Взаимный обмен — взять смену коллеги взамен</label>
          </div>
          {form.mutual && (
            <div className="form-row">
              <label>Смена взамен {targetEmployee ? `(${targetEmployee.last_name} ${targetEmployee.first_name})` : '(сначала выберите сотрудника)'}</label>
              <select className="input" required value={form.requested_shift_id} disabled={!targetEmployee}
                onChange={(e) => setForm({ ...form, requested_shift_id: e.target.value })}>
                <option value="">Выберите смену взамен</option>
                {shifts.filter((sh) => sh.employee_id === Number(form.target_employee_id)).map((sh) => <option key={sh.id} value={sh.id}>{shiftLabel(sh.id)}</option>)}
              </select>
            </div>
          )}

          <div className="card card-pad" style={{ background: 'var(--surface-2)', marginBottom: 14, boxShadow: 'none' }}>
            <div className="card-head" style={{ marginBottom: 10 }}>
              <div>
                <div className="card-title" style={{ fontSize: 13 }}>Выбор смены на ленте времени</div>
                <div className="card-hint">Кликните по смене: своя — станет передаваемой, смена коллеги — он станет получателем и смена будет «взамен»</div>
              </div>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <button type="button" className="btn btn-sm" onClick={() => setModalDay(addDays(modalDay, -1))}>←</button>
                <input className="input input-sm" type="date" value={inputDate(modalDay)}
                  onChange={(e) => e.target.value && setModalDay(startOfDay(new Date(e.target.value + 'T00:00:00')))} />
                <button type="button" className="btn btn-sm" onClick={() => setModalDay(addDays(modalDay, 1))}>→</button>
              </div>
            </div>
            <div className="modal-timeline">
              <ShiftTimeline
                date={modalDay}
                employees={timelineEmployees}
                shifts={shifts}
                onSelectShift={() => {}}
                selectMode
                onPickShift={handlePickInModal}
                selectedShiftIds={selectedIds}
                compact
              />
            </div>
          </div>

          {error && <div className="notice" style={{ marginBottom: 12 }}>{error}</div>}
          <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
            <button type="button" className="btn" onClick={() => setModalOpen(false)}>Отмена</button>
            <button className="btn btn-primary" type="submit" disabled={saving}>{saving ? 'Отправка...' : 'Отправить заявку'}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
