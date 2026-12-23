import React, { useEffect, useMemo, useState } from 'react';
import { api } from '../api/client';
import { Modal } from '../components/Modal';
import { QuickCheckInModal } from '../components/QuickCheckInModal';
import { useAuth } from '../context/AuthContext';
import { Room } from '../types';

const STATUS_LABEL: Record<string, string> = { Free: 'Свободен', Occupied: 'Занят', Cleaning: 'Уборка', Maintenance: 'Ремонт' };
const STATUS_OPTIONS = ['Free', 'Occupied', 'Cleaning', 'Maintenance'] as const;
type RoomForm = { room_number: string; room_type: string; capacity: number; status: string };
const empty = (): RoomForm => ({ room_number: '', room_type: 'Стандарт', capacity: 2, status: 'Free' });

export const RoomsPage: React.FC = () => {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('manage_rooms');
  const canCheckIn = hasPermission('manage_guests') && hasPermission('manage_stays');
  const [rooms, setRooms] = useState<Room[]>([]);
  const [view, setView] = useState<'grid' | 'table'>('grid');
  const [filter, setFilter] = useState<string>('all');
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Room | null>(null);
  const [form, setForm] = useState<RoomForm>(empty());
  const [checkInRoom, setCheckInRoom] = useState<Room | null>(null);
  const [error, setError] = useState('');

  const load = async () => {
    try {
      const data = await api.get<Room[]>('/api/rooms');
      setRooms(data);
      setSelectedId((prev) => (prev && data.some((r) => r.id === prev) ? prev : (data[0]?.id ?? null)));
    } catch (e: any) { setError(e.message); }
  };
  useEffect(() => { load(); }, []);

  const selected = useMemo(() => rooms.find((r) => r.id === selectedId) || null, [rooms, selectedId]);
  const filtered = useMemo(() => {
    return rooms.filter((r) => {
      const byStatus = filter === 'all' || r.status === filter;
      const q = query.trim().toLowerCase();
      const byQuery = !q || [r.room_number, r.room_type, r.current_guest].filter(Boolean).some((v) => String(v).toLowerCase().includes(q));
      return byStatus && byQuery;
    });
  }, [rooms, filter, query]);
  const counts = useMemo(() => ({ all: rooms.length, Free: rooms.filter(r=>r.status==='Free').length, Occupied: rooms.filter(r=>r.status==='Occupied').length, Cleaning: rooms.filter(r=>r.status==='Cleaning').length, Maintenance: rooms.filter(r=>r.status==='Maintenance').length }), [rooms]);

  const openCreate = () => { setEditing(null); setForm(empty()); setModalOpen(true); };
  const openEdit = (r: Room) => { setEditing(r); setForm({ room_number: r.room_number, room_type: r.room_type, capacity: r.capacity, status: r.status }); setModalOpen(true); };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const payload = { ...form, capacity: Number(form.capacity) };
      if (editing) await api.put(`/api/rooms/${editing.id}`, payload);
      else await api.post('/api/rooms', payload);
      setModalOpen(false); setEditing(null); await load();
    } catch (err: any) { setError(err.message); }
  };

  const remove = async (r: Room) => {
    if (!window.confirm(`Удалить номер ${r.room_number}?`)) return;
    setError('');
    try { await api.delete(`/api/rooms/${r.id}`); await load(); } catch (err: any) { setError(err.message); }
  };

  const changeStatus = async (roomId: number, status: string) => {
    try { await api.put(`/api/rooms/${roomId}`, { status }); await load(); } catch (err: any) { setError(err.message); }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Номера</h1>
          <div className="page-sub">Шахматка, статусы и карточка номера</div>
        </div>
        <div className="header-actions">
          <div className="seg">
            <button className={view === 'grid' ? 'active' : ''} onClick={() => setView('grid')}>Сетка</button>
            <button className={view === 'table' ? 'active' : ''} onClick={() => setView('table')}>Таблица</button>
          </div>
          {canManage && <button className="btn btn-primary" onClick={openCreate}>+ Добавить номер</button>}
        </div>
      </div>
      {error && <div className="notice" style={{ marginBottom: 14 }}>{error}</div>}

      <div className="card card-pad" style={{ marginBottom: 16 }}>
        <div className="filters" style={{ marginBottom: 0 }}>
          <input className="input" placeholder="Поиск: номер, тип, гость..." value={query} onChange={(e) => setQuery(e.target.value)} style={{ minWidth: 260 }} />
          <div className="seg">
            {(['all', 'Free', 'Occupied', 'Cleaning', 'Maintenance'] as const).map((s) => (
              <button key={s} className={filter === s ? 'active' : ''} onClick={() => setFilter(s)}>
                {s === 'all' ? 'Все' : STATUS_LABEL[s]} ({counts[s]})
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="split">
        <div className="card card-pad" style={{ minHeight: 420 }}>
          <div className="card-head">
            <div className="card-title">{view === 'grid' ? 'Шахматка' : 'Список номеров'}</div>
            <div className="card-hint">{filtered.length} шт.</div>
          </div>

          {view === 'grid' ? (
            <div className="room-board">
              {filtered.map((r) => (
                <div key={r.id} className={`room-tile-wrap ${canCheckIn && r.status === 'Free' ? 'has-action' : ''} ${selected?.id === r.id ? 'selected' : ''}`}>
                  <button onClick={() => setSelectedId(r.id)} className={`room-tile status-${r.status}`} style={{ textAlign: 'left', cursor: 'pointer' }}>
                    <div>
                      <div className="room-tile-num">{r.room_number}</div>
                      <div className="room-tile-type">{r.room_type} · {r.capacity} мест</div>
                    </div>
                    <div>
                      <div className="room-tile-guest">{r.current_guest || (r.status === 'Free' ? 'Готов к заселению' : '—')}</div>
                      <span className="status-pill">{STATUS_LABEL[r.status] || r.status}</span>
                    </div>
                  </button>
                  {canCheckIn && r.status === 'Free' && (
                    <button className="room-tile-action" onClick={() => { setSelectedId(r.id); setCheckInRoom(r); }}>
                      + Заселить гостя
                    </button>
                  )}
                </div>
              ))}
              {filtered.length === 0 && <div className="muted">Ничего не найдено</div>}
            </div>
          ) : (
            <div className="table-wrap">
              <table>
                <thead><tr><th>Номер</th><th>Тип</th><th>Вмест.</th><th>Статус</th><th>Гость</th>{canCheckIn && <th></th>}</tr></thead>
                <tbody>
                  {filtered.map((r) => (
                    <tr key={r.id} onClick={() => setSelectedId(r.id)} style={{ cursor: 'pointer', background: selected?.id === r.id ? '#f3faf7' : undefined }}>
                      <td><strong>{r.room_number}</strong></td>
                      <td>{r.room_type}</td>
                      <td>{r.capacity}</td>
                      <td><span className={`badge ${r.status}`}>{STATUS_LABEL[r.status] || r.status}</span></td>
                      <td style={{ color: 'var(--muted)' }}>{r.current_guest || '—'}</td>
                      {canCheckIn && (
                        <td>{r.status === 'Free' && <button className="btn btn-sm btn-primary" onClick={(e) => { e.stopPropagation(); setSelectedId(r.id); setCheckInRoom(r); }}>+ Заселить</button>}</td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="card detail-pane">
          {!selected ? (
            <div className="detail-empty">Выберите номер, чтобы увидеть детали</div>
          ) : (
            <>
              <div className="detail-head">
                <div>
                  <div style={{ color: 'var(--muted)', fontSize: 12, marginBottom: 4 }}>Номер</div>
                  <div className="detail-name">{selected.room_number}</div>
                  <div style={{ marginTop: 8 }}><span className={`badge ${selected.status}`}>{STATUS_LABEL[selected.status] || selected.status}</span></div>
                </div>
                {canManage && (
                  <div className="row-actions">
                    <button className="btn btn-sm" onClick={() => openEdit(selected)}>Редактировать</button>
                    <button className="btn btn-sm" style={{ color: '#b4544a' }} onClick={() => remove(selected)}>Удалить</button>
                  </div>
                )}
              </div>

              <div className="detail-grid">
                <div><div className="field-label">Категория</div><div className="field-value">{selected.room_type}</div></div>
                <div><div className="field-label">Вместимость</div><div className="field-value">{selected.capacity} чел.</div></div>
                <div style={{ gridColumn: '1 / -1' }}><div className="field-label">Текущий гость</div><div className="field-value">{selected.current_guest || 'Нет активного проживания'}</div></div>
              </div>

              {canCheckIn && selected.status === 'Free' && (
                <div className="checkin-cta">
                  <div>
                    <div style={{ fontWeight: 700 }}>Номер свободен — можно заселить прямо сейчас</div>
                    <div className="card-hint">Создайте гостя или выберите существующего и оформите проживание в одном окне</div>
                  </div>
                  <button className="btn btn-primary" onClick={() => setCheckInRoom(selected)}>+ Заселить гостя</button>
                </div>
              )}

              {canManage && (
                <div style={{ marginTop: 24, paddingTop: 16, borderTop: '1px solid var(--line)' }}>
                  <div className="field-label" style={{ marginBottom: 8 }}>Сменить статус</div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    {STATUS_OPTIONS.map((s) => (
                      <button key={s} className={`btn btn-sm ${selected.status === s ? 'btn-primary' : ''}`} onClick={() => changeStatus(selected.id, s)} disabled={selected.status === s}>{STATUS_LABEL[s]}</button>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      <Modal title={editing ? 'Редактирование номера' : 'Новый номер'} open={modalOpen} onClose={() => { setModalOpen(false); setEditing(null); }}>
        <form onSubmit={save}>
          <div className="form-row"><label>Номер комнаты</label><input className="input" required value={form.room_number} onChange={(e) => setForm({ ...form, room_number: e.target.value })} /></div>
          <div className="form-row"><label>Категория</label><input className="input" required value={form.room_type} onChange={(e) => setForm({ ...form, room_type: e.target.value })} /></div>
          <div className="form-row"><label>Вместимость</label><input className="input" type="number" min={1} value={form.capacity} onChange={(e) => setForm({ ...form, capacity: Number(e.target.value) })} /></div>
          <div className="form-row">
            <label>Статус</label>
            <select className="input" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
              {STATUS_OPTIONS.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
            </select>
          </div>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
            <button type="button" className="btn" onClick={() => { setModalOpen(false); setEditing(null); }}>Отмена</button>
            <button className="btn btn-primary" type="submit">Сохранить</button>
          </div>
        </form>
      </Modal>

      <QuickCheckInModal
        room={checkInRoom}
        open={Boolean(checkInRoom)}
        onClose={() => setCheckInRoom(null)}
        onDone={load}
      />
    </div>
  );
};
