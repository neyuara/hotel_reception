import React, { useEffect, useState } from 'react';
import { api } from '../api/client';
import { Modal } from '../components/Modal';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { Room } from '../types';

export const RoomsPage: React.FC = () => {
  const { hasPermission } = useAuth();
  const [rooms, setRooms] = useState<Room[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({ room_number: '', room_type: 'Стандарт', capacity: 2, status: 'Free' });

  const load = () => api.get<Room[]>('/api/rooms').then(setRooms);
  useEffect(() => { load(); }, []);

  const changeStatus = async (roomId: number, status: string) => {
    await api.put(`/api/rooms/${roomId}`, { status });
    load();
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.post('/api/rooms', { ...form, capacity: Number(form.capacity) });
    setModalOpen(false);
    setForm({ room_number: '', room_type: 'Стандарт', capacity: 2, status: 'Free' });
    load();
  };

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">Номера</h1>
        {hasPermission('manage_rooms') && (
          <button className="btn btn-primary" onClick={() => setModalOpen(true)}>+ Добавить номер</button>
        )}
      </div>

      <div className="card table-wrap">
        <table>
          <thead><tr><th>Номер</th><th>Категория</th><th>Вместимость</th><th>Текущий гость</th><th>Статус</th>{hasPermission('manage_rooms') && <th>Смена статуса</th>}</tr></thead>
          <tbody>
            {rooms.map((r) => (
              <tr key={r.id}>
                <td><b>№{r.room_number}</b></td>
                <td>{r.room_type}</td>
                <td>{r.capacity} чел.</td>
                <td>{r.current_guest || '—'}</td>
                <td><StatusBadge status={r.status} /></td>
                {hasPermission('manage_rooms') && (
                  <td>
                    <select value={r.status} onChange={(e) => changeStatus(r.id, e.target.value)} style={{ width: 160 }}>
                      <option value="Free">Свободен</option>
                      <option value="Occupied">Занят</option>
                      <option value="Cleaning">Уборка</option>
                      <option value="Maintenance">Обслуживание</option>
                    </select>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Modal title="Добавить номер" open={modalOpen} onClose={() => setModalOpen(false)}>
        <form onSubmit={handleCreate}>
          <div className="form-row"><label>Номер комнаты</label><input className="input" required value={form.room_number} onChange={(e) => setForm({ ...form, room_number: e.target.value })} /></div>
          <div className="form-row"><label>Тип номера</label><input className="input" required value={form.room_type} onChange={(e) => setForm({ ...form, room_type: e.target.value })} /></div>
          <div className="form-row"><label>Вместимость</label><input className="input" type="number" min={1} value={form.capacity} onChange={(e) => setForm({ ...form, capacity: Number(e.target.value) })} /></div>
          <button className="btn btn-primary" type="submit">Создать</button>
        </form>
      </Modal>
    </div>
  );
};
