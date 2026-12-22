import React, { useEffect, useMemo, useState } from 'react';
import { api } from '../api/client';
import { Modal } from '../components/Modal';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { Guest, Room, Stay } from '../types';

type StayForm = {
  guest_id: string;
  room_id: string;
  check_in: string;
  check_out: string;
  actual_check_in: string;
  actual_check_out: string;
  status: string;
  allergies: string;
  diet_preferences: string;
  special_requests: string;
  notes: string;
};

const STATUS_OPTIONS = [
  { value: 'planned', label: 'Запланировано' },
  { value: 'checked_in', label: 'Заселён' },
  { value: 'checked_out', label: 'Выселен' },
  { value: 'cancelled', label: 'Отменено' },
];

function pad(n: number) { return String(n).padStart(2, '0'); }
function toLocalInput(iso?: string | null) {
  if (!iso) return '';
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function fromLocalInput(v: string) { return v ? new Date(v).toISOString() : null; }
function fmtDate(v?: string | null) { return v ? new Date(v).toLocaleString('ru-RU') : '—'; }
function emptyForm(): StayForm {
  const now = new Date();
  const inDt = new Date(now); inDt.setHours(14,0,0,0);
  const outDt = new Date(now); outDt.setDate(outDt.getDate()+1); outDt.setHours(12,0,0,0);
  return {
    guest_id: '', room_id: '', check_in: toLocalInput(inDt.toISOString()), check_out: toLocalInput(outDt.toISOString()),
    actual_check_in: '', actual_check_out: '', status: 'planned', allergies: '', diet_preferences: '', special_requests: '', notes: ''
  };
}

export const StaysPage: React.FC = () => {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('manage_stays');

  const [stays, setStays] = useState<Stay[]>([]);
  const [guests, setGuests] = useState<Guest[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [filter, setFilter] = useState<string>('all');
  const [query, setQuery] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Stay | null>(null);
  const [form, setForm] = useState<StayForm>(emptyForm());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const [s, g, r] = await Promise.all([
        api.get<Stay[]>('/api/stays'),
        api.get<Guest[]>('/api/guests').catch(() => [] as Guest[]),
        api.get<Room[]>('/api/rooms').catch(() => [] as Room[]),
      ]);
      setStays(s);
      setGuests(g);
      setRooms(r);
      setSelectedId((prev) => (prev && s.some((x) => x.id === prev) ? prev : (s[0]?.id ?? null)));
      setError('');
    } catch (e: any) {
      setError(e.message || 'Не удалось загрузить проживания');
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { load(); }, []);

  const selected = useMemo(() => stays.find((s) => s.id === selectedId) || null, [stays, selectedId]);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return stays.filter((s) => {
      const byStatus = filter === 'all' || s.status === filter;
      const byQuery = !q || [s.guest_name, s.room_number, s.status, s.id].filter(Boolean).some((v) => String(v).toLowerCase().includes(q));
      return byStatus && byQuery;
    });
  }, [stays, filter, query]);

  const counts = useMemo(() => ({
    all: stays.length,
    planned: stays.filter((s) => s.status === 'planned').length,
    checked_in: stays.filter((s) => s.status === 'checked_in').length,
    checked_out: stays.filter((s) => s.status === 'checked_out').length,
    cancelled: stays.filter((s) => s.status === 'cancelled').length,
  }), [stays]);

  const openCreate = () => { setEditing(null); setForm(emptyForm()); setModalOpen(true); };
  const openEdit = (s: Stay) => {
    setEditing(s);
    setForm({
      guest_id: String(s.guest_id),
      room_id: String(s.room_id),
      check_in: toLocalInput(s.check_in),
      check_out: toLocalInput(s.check_out),
      actual_check_in: toLocalInput(s.actual_check_in),
      actual_check_out: toLocalInput(s.actual_check_out),
      status: s.status,
      allergies: s.allergies || '',
      diet_preferences: s.diet_preferences || '',
      special_requests: s.special_requests || '',
      notes: s.notes || '',
    });
    setModalOpen(true);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true); setError('');
    try {
      const payload: any = {
        guest_id: Number(form.guest_id),
        room_id: Number(form.room_id),
        check_in: fromLocalInput(form.check_in),
        check_out: fromLocalInput(form.check_out),
        status: form.status,
        allergies: form.allergies || null,
        diet_preferences: form.diet_preferences || null,
        special_requests: form.special_requests || null,
        notes: form.notes || null,
      };
      if (form.actual_check_in) payload.actual_check_in = fromLocalInput(form.actual_check_in);
      if (form.actual_check_out) payload.actual_check_out = fromLocalInput(form.actual_check_out);
      if (editing) await api.put(`/api/stays/${editing.id}`, payload);
      else await api.post('/api/stays', payload);
      setModalOpen(false); setEditing(null); await load();
    } catch (err: any) { setError(err.message || 'Ошибка сохранения'); }
    finally { setSaving(false); }
  };

  const act = async (fn: () => Promise<any>) => {
    setError('');
    try { await fn(); await load(); } catch (e: any) { setError(e.message || 'Ошибка'); }
  };

  const remove = async (s: Stay) => {
    if (!window.confirm(`Удалить проживание #${s.id}?`)) return;
    await act(() => api.delete(`/api/stays/${s.id}`));
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Проживания</h1>
          <div className="page-sub">Заезды, выезды, заселение и история проживания</div>
        </div>
        <div className="header-actions">
          {canManage && <button className="btn btn-primary" onClick={openCreate}>+ Новое проживание</button>}
        </div>
      </div>
      {error && <div className="notice" style={{ marginBottom: 14 }}>{error}</div>}

      <div className="card card-pad" style={{ marginBottom: 16 }}>
        <div className="filters" style={{ marginBottom: 0 }}>
          <input className="input" placeholder="Поиск: гость, номер, статус..." value={query} onChange={(e) => setQuery(e.target.value)} style={{ minWidth: 260 }} />
          <div className="seg">
            {(['all','planned','checked_in','checked_out','cancelled'] as const).map((s) => (
              <button key={s} className={filter === s ? 'active' : ''} onClick={() => setFilter(s)}>
                {s === 'all' ? 'Все' : STATUS_OPTIONS.find(x=>x.value===s)?.label} ({counts[s]})
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="split">
        <div className="card card-pad" style={{ minHeight: 420 }}>
          <div className="card-head">
            <div className="card-title">Список проживаний</div>
            <div className="card-hint">{filtered.length} записей</div>
          </div>
          {loading ? <div className="muted">Загрузка...</div> : (
            <div className="table-wrap">
              <table>
                <thead><tr><th>ID</th><th>Гость</th><th>Номер</th><th>Заезд</th><th>Выезд</th><th>Статус</th></tr></thead>
                <tbody>
                  {filtered.map((s) => (
                    <tr key={s.id} onClick={() => setSelectedId(s.id)} style={{ cursor: 'pointer', background: selectedId === s.id ? '#f3faf7' : undefined }}>
                      <td style={{ color: 'var(--muted)' }}>#{s.id}</td>
                      <td><strong>{s.guest_name || `Гость #${s.guest_id}`}</strong></td>
                      <td>{s.room_number ? `№ ${s.room_number}` : `#${s.room_id}`}</td>
                      <td>{new Date(s.check_in).toLocaleDateString('ru-RU')}</td>
                      <td>{new Date(s.check_out).toLocaleDateString('ru-RU')}</td>
                      <td><StatusBadge status={s.status} /></td>
                    </tr>
                  ))}
                  {filtered.length === 0 && <tr><td colSpan={6} className="muted">Проживания не найдены</td></tr>}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="card detail-pane">
          {!selected ? <div className="detail-empty">Выберите проживание</div> : (
            <>
              <div className="detail-head">
                <div>
                  <div style={{ color: 'var(--muted)', fontSize: 12, marginBottom: 4 }}>Проживание #{selected.id}</div>
                  <div className="detail-name">{selected.guest_name || `Гость #${selected.guest_id}`}</div>
                  <div style={{ marginTop: 8, display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                    <StatusBadge status={selected.status} />
                    <span className="pill">Номер <strong style={{ marginLeft: 6 }}>{selected.room_number || selected.room_id}</strong></span>
                  </div>
                </div>
                {canManage && (
                  <div className="row-actions">
                    <button className="btn btn-sm" onClick={() => openEdit(selected)}>Редактировать</button>
                    <button className="btn btn-sm" style={{ color: '#b4544a' }} onClick={() => remove(selected)}>Удалить</button>
                  </div>
                )}
              </div>

              <div className="detail-grid">
                <div><div className="field-label">Плановый заезд</div><div className="field-value">{fmtDate(selected.check_in)}</div></div>
                <div><div className="field-label">Плановый выезд</div><div className="field-value">{fmtDate(selected.check_out)}</div></div>
                <div><div className="field-label">Фактический заезд</div><div className="field-value">{fmtDate(selected.actual_check_in)}</div></div>
                <div><div className="field-label">Фактический выезд</div><div className="field-value">{fmtDate(selected.actual_check_out)}</div></div>
                <div><div className="field-label">Аллергии</div><div className="field-value">{selected.allergies || '—'}</div></div>
                <div><div className="field-label">Питание</div><div className="field-value">{selected.diet_preferences || '—'}</div></div>
                <div style={{ gridColumn: '1 / -1' }}><div className="field-label">Особые пожелания</div><div className="field-value">{selected.special_requests || '—'}</div></div>
                <div style={{ gridColumn: '1 / -1' }}><div className="field-label">Примечания</div><div className="field-value">{selected.notes || '—'}</div></div>
              </div>

              {canManage && (
                <div style={{ marginTop: 24, paddingTop: 16, borderTop: '1px solid var(--line)', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {selected.status === 'planned' && <button className="btn btn-primary" onClick={() => act(() => api.post(`/api/stays/${selected.id}/check-in`))}>Заселить</button>}
                  {selected.status === 'checked_in' && <button className="btn btn-primary" onClick={() => act(() => api.post(`/api/stays/${selected.id}/check-out`))}>Выселить</button>}
                  {(selected.status === 'planned' || selected.status === 'checked_in') && (
                    <button className="btn" onClick={() => act(() => api.post(`/api/stays/${selected.id}/cancel`))}>Отменить проживание</button>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      <Modal title={editing ? `Редактирование проживания #${editing.id}` : 'Новое проживание'} open={modalOpen} onClose={() => { setModalOpen(false); setEditing(null); }}>
        <form onSubmit={save}>
          <div className="form-row">
            <label>Гость</label>
            <select className="input" required value={form.guest_id} onChange={(e) => setForm({ ...form, guest_id: e.target.value })}>
              <option value="">Выберите гостя</option>
              {guests.map((g) => <option key={g.id} value={g.id}>{g.last_name} {g.first_name} {g.middle_name || ''}</option>)}
            </select>
          </div>
          <div className="form-row">
            <label>Номер</label>
            <select className="input" required value={form.room_id} onChange={(e) => setForm({ ...form, room_id: e.target.value })}>
              <option value="">Выберите номер</option>
              {rooms.map((r) => <option key={r.id} value={r.id}>№ {r.room_number} ({r.room_type}, {r.status})</option>)}
            </select>
          </div>
          <div className="form-row"><label>Плановый заезд</label><input className="input" type="datetime-local" required value={form.check_in} onChange={(e) => setForm({ ...form, check_in: e.target.value })} /></div>
          <div className="form-row"><label>Плановый выезд</label><input className="input" type="datetime-local" required value={form.check_out} onChange={(e) => setForm({ ...form, check_out: e.target.value })} /></div>
          <div className="form-row">
            <label>Статус</label>
            <select className="input" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
              {STATUS_OPTIONS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
            </select>
          </div>
          <div className="form-row"><label>Фактический заезд (опционально)</label><input className="input" type="datetime-local" value={form.actual_check_in} onChange={(e) => setForm({ ...form, actual_check_in: e.target.value })} /></div>
          <div className="form-row"><label>Фактический выезд (опционально)</label><input className="input" type="datetime-local" value={form.actual_check_out} onChange={(e) => setForm({ ...form, actual_check_out: e.target.value })} /></div>
          <div className="form-row"><label>Аллергии</label><input className="input" value={form.allergies} onChange={(e) => setForm({ ...form, allergies: e.target.value })} /></div>
          <div className="form-row"><label>Предпочтения по питанию</label><input className="input" value={form.diet_preferences} onChange={(e) => setForm({ ...form, diet_preferences: e.target.value })} /></div>
          <div className="form-row"><label>Особые пожелания</label><textarea className="input" value={form.special_requests} onChange={(e) => setForm({ ...form, special_requests: e.target.value })} /></div>
          <div className="form-row"><label>Примечания</label><textarea className="input" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
            <button type="button" className="btn" onClick={() => { setModalOpen(false); setEditing(null); }}>Отмена</button>
            <button className="btn btn-primary" type="submit" disabled={saving}>{saving ? 'Сохранение...' : 'Сохранить'}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
