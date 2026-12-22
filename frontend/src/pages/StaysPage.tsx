import React, { useEffect, useState } from 'react';
import { api } from '../api/client';
import { Modal } from '../components/Modal';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { Guest, Room, Stay } from '../types';

export const StaysPage: React.FC = () => {
  const { hasPermission } = useAuth();
  const [stays, setStays] = useState<Stay[]>([]);
  const [guests, setGuests] = useState<Guest[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    guest_id: '', room_id: '', check_in: '', check_out: '', allergies: '', diet_preferences: '', special_requests: ''
  });

  const load = () => {
    api.get<Stay[]>('/api/stays').then(setStays);
    api.get<Guest[]>('/api/guests').then(setGuests).catch(() => {});
    api.get<Room[]>('/api/rooms').then(setRooms).catch(() => {});
  };
  useEffect(() => { load(); }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.post('/api/stays', {
      ...form,
      guest_id: Number(form.guest_id),
      room_id: Number(form.room_id),
      check_in: new Date(form.check_in).toISOString(),
      check_out: new Date(form.check_out).toISOString(),
    });
    setModalOpen(false);
    load();
  };

  const checkIn = async (id: number) => { await api.post(`/api/stays/${id}/check-in`); load(); };
  const checkOut = async (id: number) => { await api.post(`/api/stays/${id}/check-out`); load(); };

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">Проживания</h1>
        {hasPermission('manage_stays') && (
          <button className="btn btn-primary" onClick={() => setModalOpen(true)}>+ Новое проживание</button>
        )}
      </div>

      <div className="card table-wrap">
        <table>
          <thead><tr><th>Гость</th><th>Номер</th><th>Заезд</th><th>Выезд</th><th>Пожелания / Аллергии</th><th>Статус</th><th>Действия</th></tr></thead>
          <tbody>
            {stays.map((s) => (
              <tr key={s.id}>
                <td><b>{s.guest_name}</b></td>
                <td>№{s.room_number}</td>
                <td>{new Date(s.check_in).toLocaleDateString('ru-RU')}</td>
                <td>{new Date(s.check_out).toLocaleDateString('ru-RU')}</td>
                <td className="muted">{[s.allergies && `Аллергия: ${s.allergies}`, s.special_requests].filter(Boolean).join(' • ') || '—'}</td>
                <td><StatusBadge status={s.status} /></td>
                <td className="flex-gap">
                  {hasPermission('manage_stays') && s.status === 'planned' && (
                    <button className="btn btn-sm btn-success" onClick={() => checkIn(s.id)}>Заселить</button>
                  )}
                  {hasPermission('manage_stays') && s.status === 'checked_in' && (
                    <button className="btn btn-sm" onClick={() => checkOut(s.id)}>Выселить</button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Modal title="Новое проживание" open={modalOpen} onClose={() => setModalOpen(false)}>
        <form onSubmit={handleCreate}>
          <div className="form-row">
            <label>Гость</label>
            <select required value={form.guest_id} onChange={(e) => setForm({ ...form, guest_id: e.target.value })}>
              <option value="">Выберите гостя</option>
              {guests.map((g) => <option key={g.id} value={g.id}>{g.last_name} {g.first_name}</option>)}
            </select>
          </div>
          <div className="form-row">
            <label>Номер</label>
            <select required value={form.room_id} onChange={(e) => setForm({ ...form, room_id: e.target.value })}>
              <option value="">Выберите номер</option>
              {rooms.map((r) => <option key={r.id} value={r.id}>№{r.room_number} ({r.room_type})</option>)}
            </select>
          </div>
          <div className="form-row"><label>Дата заселения</label><input className="input" type="datetime-local" required value={form.check_in} onChange={(e) => setForm({ ...form, check_in: e.target.value })} /></div>
          <div className="form-row"><label>Дата выезда</label><input className="input" type="datetime-local" required value={form.check_out} onChange={(e) => setForm({ ...form, check_out: e.target.value })} /></div>
          <div className="form-row"><label>Аллергии</label><input className="input" value={form.allergies} onChange={(e) => setForm({ ...form, allergies: e.target.value })} /></div>
          <div className="form-row"><label>Особые пожелания</label><textarea value={form.special_requests} onChange={(e) => setForm({ ...form, special_requests: e.target.value })} /></div>
          <button className="btn btn-primary" type="submit">Создать</button>
        </form>
      </Modal>
    </div>
  );
};
