import React, { useEffect, useMemo, useState } from 'react';
import { api } from '../api/client';
import { Modal } from '../components/Modal';
import { ShiftTimeline } from '../components/ShiftTimeline';
import { useAuth } from '../context/AuthContext';
import { Employee, Shift } from '../types';

type ShiftForm = {
  employee_id: string;
  start_at: string;
  end_at: string;
  status: string;
};

const STATUS_OPTIONS = [
  { value: 'scheduled', label: 'Запланирована' },
  { value: 'active', label: 'На смене' },
  { value: 'completed', label: 'Завершена' },
  { value: 'cancelled', label: 'Отменена' },
];

function pad(n: number) { return String(n).padStart(2, '0'); }
function toLocalInput(iso: string) {
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function dateInputValue(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
function startOfDay(d: Date) { const x = new Date(d); x.setHours(0,0,0,0); return x; }
function addDays(d: Date, n: number) { const x = new Date(d); x.setDate(x.getDate() + n); return x; }
function sameDay(a: Date, b: Date) { return a.getFullYear()===b.getFullYear() && a.getMonth()===b.getMonth() && a.getDate()===b.getDate(); }
function fmtTime(v: string) { return new Date(v).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }); }
function fmtDay(d: Date) { return d.toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }); }

export const ShiftsPage: React.FC = () => {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('manage_shifts');
  const canViewEmployees = hasPermission('view_employees');

  const [shifts, setShifts] = useState<Shift[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [date, setDate] = useState<Date>(() => startOfDay(new Date()));
  const [view, setView] = useState<'timeline' | 'table'>('timeline');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Shift | null>(null);
  const [form, setForm] = useState<ShiftForm>({ employee_id: '', start_at: '', end_at: '', status: 'scheduled' });
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const [sh, emps] = await Promise.all([
        api.get<Shift[]>('/api/shifts'),
        canViewEmployees ? api.get<Employee[]>('/api/employees') : Promise.resolve([] as Employee[]),
      ]);
      setShifts(sh);
      if (canViewEmployees) {
        setEmployees(emps);
      } else {
        // Without view_employees we can still show the people present in shifts
        const byId = new Map<number, Employee>();
        sh.forEach((s) => {
          if (!byId.has(s.employee_id)) {
            byId.set(s.employee_id, {
              id: s.employee_id,
              login: '',
              role_id: 0,
              first_name: '',
              last_name: s.employee_name || `Сотрудник #${s.employee_id}`,
              is_active: true,
              skills: [],
            });
          }
        });
        setEmployees([...byId.values()].sort((a, b) => a.last_name.localeCompare(b.last_name, 'ru')));
      }
    } catch (e: any) {
      setError(e.message || 'Не удалось загрузить смены');
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { load(); }, [canViewEmployees]);

  const dayStart = useMemo(() => startOfDay(date), [date]);
  const dayEnd = useMemo(() => addDays(dayStart, 1), [dayStart]);

  const dayShifts = useMemo(() => {
    const s = dayStart.getTime();
    const e = dayEnd.getTime();
    return shifts
      .filter((sh) => {
        const a = new Date(sh.start_at).getTime();
        const b = new Date(sh.end_at).getTime();
        return b > s && a < e;
      })
      .sort((a, b) => new Date(a.start_at).getTime() - new Date(b.start_at).getTime());
  }, [shifts, dayStart, dayEnd]);

  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  const onShiftNow = useMemo(() => {
    const t = now.getTime();
    return dayShifts.filter((sh) => {
      const a = new Date(sh.start_at).getTime();
      const b = new Date(sh.end_at).getTime();
      return t >= a && t <= b && sh.status !== 'cancelled';
    });
  }, [dayShifts, now]);
  const upcoming = useMemo(() => {
    const t = now.getTime();
    return dayShifts.filter((sh) => new Date(sh.start_at).getTime() > t && sh.status !== 'cancelled').slice(0, 6);
  }, [dayShifts, now]);

  const openCreate = (employeeId?: number, hour?: number) => {
    if (!canManage) return;
    const base = new Date(dayStart);
    base.setHours(hour ?? 9, 0, 0, 0);
    const end = new Date(base);
    end.setHours(base.getHours() + 8);
    setEditing(null);
    setForm({
      employee_id: employeeId ? String(employeeId) : (employees[0] ? String(employees[0].id) : ''),
      start_at: toLocalInput(base.toISOString()),
      end_at: toLocalInput(end.toISOString()),
      status: 'scheduled',
    });
    setModalOpen(true);
  };

  const openEdit = (shift: Shift) => {
    setEditing(shift);
    setForm({
      employee_id: String(shift.employee_id),
      start_at: toLocalInput(shift.start_at),
      end_at: toLocalInput(shift.end_at),
      status: shift.status || 'scheduled',
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage) return;
    setSaving(true);
    setError('');
    try {
      const payload = {
        employee_id: Number(form.employee_id),
        start_at: new Date(form.start_at).toISOString(),
        end_at: new Date(form.end_at).toISOString(),
        status: form.status,
      };
      if (editing) {
        await api.put(`/api/shifts/${editing.id}`, payload);
      } else {
        await api.post('/api/shifts', payload);
      }
      setModalOpen(false);
      setEditing(null);
      await load();
    } catch (err: any) {
      setError(err.message || 'Ошибка сохранения смены');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!editing || !canManage) return;
    if (!window.confirm('Удалить смену?')) return;
    setSaving(true);
    setError('');
    try {
      await api.delete(`/api/shifts/${editing.id}`);
      setModalOpen(false);
      setEditing(null);
      await load();
    } catch (err: any) {
      setError(err.message || 'Ошибка удаления смены');
    } finally {
      setSaving(false);
    }
  };

  const employeeName = (id: number) => {
    const e = employees.find((x) => x.id === id);
    return e ? `${e.last_name} ${e.first_name}` : `Сотрудник #${id}`;
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Смены / график</h1>
          <div className="page-sub">Лента смен по сотрудникам. Видно, кто на смене сейчас и кто будет позже.</div>
        </div>
        <div className="header-actions">
          <div className="seg">
            <button className={view === 'timeline' ? 'active' : ''} onClick={() => setView('timeline')}>Лента</button>
            <button className={view === 'table' ? 'active' : ''} onClick={() => setView('table')}>Таблица</button>
          </div>
          {canManage && <button className="btn btn-primary" onClick={() => openCreate()}>+ Назначить смену</button>}
        </div>
      </div>

      {error && <div className="notice" style={{ marginBottom: 14 }}>{error}</div>}

      <div className="kpi-grid" style={{ gridTemplateColumns: 'repeat(4, minmax(0,1fr))', marginBottom: 16 }}>
        <div className="card kpi">
          <div className="kpi-label">Смен в этот день</div>
          <div className="kpi-value">{dayShifts.length}</div>
          <div className="kpi-meta">{fmtDay(dayStart)}</div>
        </div>
        <div className="card kpi">
          <div className="kpi-label">Сейчас на смене</div>
          <div className="kpi-value" style={{ color: 'var(--accent)' }}>{onShiftNow.length}</div>
          <div className="kpi-meta">{sameDay(dayStart, new Date()) ? 'по текущему времени' : 'для выбранного дня неактуально'}</div>
        </div>
        <div className="card kpi">
          <div className="kpi-label">Будут позже</div>
          <div className="kpi-value">{sameDay(dayStart, new Date()) ? upcoming.length : dayShifts.filter((s) => s.status !== 'cancelled').length}</div>
          <div className="kpi-meta">запланированные смены</div>
        </div>
        <div className="card kpi">
          <div className="kpi-label">Сотрудников в графике</div>
          <div className="kpi-value">{employees.length}</div>
          <div className="kpi-meta">{canViewEmployees ? 'всего в системе' : 'в графике'}</div>
        </div>
      </div>

      <div className="card card-pad" style={{ marginBottom: 16 }}>
        <div className="filters" style={{ marginBottom: 0, justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <button className="btn btn-sm" onClick={() => setDate(addDays(dayStart, -1))}>← День</button>
            <button className="btn btn-sm" onClick={() => setDate(startOfDay(new Date()))}>Сегодня</button>
            <button className="btn btn-sm" onClick={() => setDate(addDays(dayStart, 1))}>День →</button>
            <input
              className="input input-sm"
              type="date"
              value={dateInputValue(dayStart)}
              onChange={(e) => e.target.value && setDate(startOfDay(new Date(e.target.value + 'T00:00:00')))}
            />
          </div>
          <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', alignItems: 'center' }}>
            <div className="card-hint">
              <strong style={{ color: 'var(--ink)' }}>На смене сейчас: </strong>
              {sameDay(dayStart, new Date())
                ? (onShiftNow.length ? onShiftNow.map((s) => employeeName(s.employee_id)).join(', ') : 'никого')
                : 'выберите сегодняшний день'}
            </div>
          </div>
        </div>
      </div>

      <div className="card card-pad">
        <div className="card-head">
          <div>
            <div className="card-title">Лента времени смен</div>
            <div className="card-hint">{fmtDay(dayStart)} · слева направо 00:00–24:00</div>
          </div>
          {canManage && <button className="btn btn-sm" onClick={() => openCreate()}>+ Смена</button>}
        </div>

        {loading ? (
          <div className="muted">Загрузка графика...</div>
        ) : view === 'timeline' ? (
          <ShiftTimeline
            date={dayStart}
            employees={employees}
            shifts={shifts}
            onSelectShift={openEdit}
            onCreateForEmployee={canManage ? (employeeId, hour) => openCreate(employeeId, hour) : undefined}
          />
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Сотрудник</th>
                  <th>Начало</th>
                  <th>Конец</th>
                  <th>Статус</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {dayShifts.map((sh) => (
                  <tr key={sh.id}>
                    <td>#{sh.id}</td>
                    <td><strong>{sh.employee_name || employeeName(sh.employee_id)}</strong></td>
                    <td>{new Date(sh.start_at).toLocaleString('ru-RU')}</td>
                    <td>{new Date(sh.end_at).toLocaleString('ru-RU')}</td>
                    <td>{STATUS_OPTIONS.find((s) => s.value === sh.status)?.label || sh.status}</td>
                    <td>
                      {canManage && <button className="btn btn-sm" onClick={() => openEdit(sh)}>Редактировать</button>}
                    </td>
                  </tr>
                ))}
                {dayShifts.length === 0 && (
                  <tr><td colSpan={6} className="muted">На выбранный день смен нет</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal title={editing ? `Смена #${editing.id}` : 'Новая смена'} open={modalOpen} onClose={() => { setModalOpen(false); setEditing(null); }}>
        <form onSubmit={handleSave}>
          <div className="form-row">
            <label>Сотрудник</label>
            <select className="input" required value={form.employee_id} onChange={(e) => setForm({ ...form, employee_id: e.target.value })} disabled={!canManage}>
              <option value="">Выберите сотрудника</option>
              {employees.map((e) => <option key={e.id} value={e.id}>{e.last_name} {e.first_name} {e.middle_name || ''}</option>)}
            </select>
          </div>
          <div className="form-row">
            <label>Начало смены</label>
            <input className="input" type="datetime-local" required value={form.start_at} onChange={(e) => setForm({ ...form, start_at: e.target.value })} disabled={!canManage} />
          </div>
          <div className="form-row">
            <label>Конец смены</label>
            <input className="input" type="datetime-local" required value={form.end_at} onChange={(e) => setForm({ ...form, end_at: e.target.value })} disabled={!canManage} />
          </div>
          <div className="form-row">
            <label>Статус</label>
            <select className="input" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} disabled={!canManage}>
              {STATUS_OPTIONS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
            </select>
          </div>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'space-between', marginTop: 8 }}>
            <div>
              {editing && canManage && (
                <button type="button" className="btn" style={{ borderColor: '#e7caca', color: '#b4544a' }} onClick={handleDelete} disabled={saving}>
                  Удалить
                </button>
              )}
            </div>
            <div style={{ display: 'flex', gap: 10 }}>
              <button type="button" className="btn" onClick={() => { setModalOpen(false); setEditing(null); }}>Отмена</button>
              {canManage && <button className="btn btn-primary" type="submit" disabled={saving}>{saving ? 'Сохранение...' : 'Сохранить'}</button>}
            </div>
          </div>
        </form>
      </Modal>
    </div>
  );
};
