import React, { useEffect, useState } from 'react';
import { api } from '../api/client';
import { Modal } from '../components/Modal';
import { useAuth } from '../context/AuthContext';
import { Guest } from '../types';

export const GuestsPage: React.FC = () => {
  const { hasPermission } = useAuth();
  const [guests, setGuests] = useState<Guest[]>([]);
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    first_name: '', last_name: '', middle_name: '', phone: '', email: '', document_type: 'Паспорт РФ', document_number: ''
  });

  const load = (q = search) => {
    const qs = q ? `?search=${encodeURIComponent(q)}` : '';
    api.get<Guest[]>(`/api/guests${qs}`).then(setGuests);
  };

  useEffect(() => { load(); }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.post('/api/guests', form);
    setModalOpen(false);
    setForm({ first_name: '', last_name: '', middle_name: '', phone: '', email: '', document_type: 'Паспорт РФ', document_number: '' });
    load();
  };

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">Гости</h1>
        <div className="flex-gap">
          <input
            className="input"
            style={{ width: 240 }}
            placeholder="Поиск по ФИО, телефону..."
            value={search}
            onChange={(e) => { setSearch(e.target.value); load(e.target.value); }}
          />
          {hasPermission('manage_guests') && (
            <button className="btn btn-primary" onClick={() => setModalOpen(true)}>+ Добавить гостя</button>
          )}
        </div>
      </div>

      <div className="card table-wrap">
        <table>
          <thead>
            <tr><th>ФИО</th><th>Телефон</th><th>Email</th><th>Документ</th></tr>
          </thead>
          <tbody>
            {guests.map((g) => (
              <tr key={g.id}>
                <td><b>{g.last_name} {g.first_name} {g.middle_name || ''}</b></td>
                <td>{g.phone || '—'}</td>
                <td>{g.email || '—'}</td>
                <td>{g.document_type ? `${g.document_type}: ${g.document_number || ''}` : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Modal title="Новый гость" open={modalOpen} onClose={() => setModalOpen(false)}>
        <form onSubmit={handleCreate}>
          <div className="form-row"><label>Фамилия</label><input className="input" required value={form.last_name} onChange={(e) => setForm({ ...form, last_name: e.target.value })} /></div>
          <div className="form-row"><label>Имя</label><input className="input" required value={form.first_name} onChange={(e) => setForm({ ...form, first_name: e.target.value })} /></div>
          <div className="form-row"><label>Отчество</label><input className="input" value={form.middle_name} onChange={(e) => setForm({ ...form, middle_name: e.target.value })} /></div>
          <div className="form-row"><label>Телефон</label><input className="input" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
          <div className="form-row"><label>Email</label><input className="input" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
          <div className="form-row"><label>Тип документа</label><input className="input" value={form.document_type} onChange={(e) => setForm({ ...form, document_type: e.target.value })} /></div>
          <div className="form-row"><label>Номер документа</label><input className="input" value={form.document_number} onChange={(e) => setForm({ ...form, document_number: e.target.value })} /></div>
          <button className="btn btn-primary" type="submit">Сохранить</button>
        </form>
      </Modal>
    </div>
  );
};
