import React, { useEffect, useMemo, useState } from 'react';
import { api } from '../api/client';
import { Modal } from '../components/Modal';
import { useAuth } from '../context/AuthContext';
import { Guest, Stay } from '../types';

type GuestForm = {
  first_name: string; last_name: string; middle_name: string; phone: string; email: string;
  document_type: string; document_number: string;
};
const empty = (): GuestForm => ({ first_name:'', last_name:'', middle_name:'', phone:'', email:'', document_type:'Паспорт', document_number:'' });

export const GuestsPage: React.FC = () => {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('manage_guests');
  const [guests, setGuests] = useState<Guest[]>([]);
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [stays, setStays] = useState<Stay[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Guest | null>(null);
  const [form, setForm] = useState<GuestForm>(empty());
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const load = async () => {
    try {
      const data = await api.get<Guest[]>('/api/guests');
      setGuests(data);
      setSelectedId((prev) => (prev && data.some((g) => g.id === prev) ? prev : (data[0]?.id ?? null)));
    } catch (e: any) { setError(e.message); }
  };
  useEffect(() => { load(); }, []);

  const selected = useMemo(() => guests.find((g) => g.id === selectedId) || null, [guests, selectedId]);

  useEffect(() => {
    if (!selectedId) { setStays([]); return; }
    api.get<Stay[]>(`/api/guests/${selectedId}/stays`).then(setStays).catch(() => setStays([]));
  }, [selectedId]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return guests;
    return guests.filter((g) => [g.last_name, g.first_name, g.middle_name, g.phone, g.email, g.document_number].filter(Boolean).some((v) => String(v).toLowerCase().includes(q)));
  }, [guests, query]);

  const openCreate = () => { setEditing(null); setForm(empty()); setModalOpen(true); };
  const openEdit = (g: Guest) => {
    setEditing(g);
    setForm({
      first_name: g.first_name || '', last_name: g.last_name || '', middle_name: g.middle_name || '',
      phone: g.phone || '', email: g.email || '', document_type: g.document_type || 'Паспорт', document_number: g.document_number || '',
    });
    setModalOpen(true);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true); setError('');
    try {
      if (editing) await api.put(`/api/guests/${editing.id}`, form);
      else await api.post('/api/guests', form);
      setModalOpen(false); setEditing(null); await load();
    } catch (err: any) { setError(err.message || 'Ошибка сохранения'); }
    finally { setSaving(false); }
  };

  const remove = async (g: Guest) => {
    if (!window.confirm(`Удалить гостя ${g.last_name} ${g.first_name}?`)) return;
    setError('');
    try { await api.delete(`/api/guests/${g.id}`); await load(); } catch (err: any) { setError(err.message); }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Гости</h1>
          <div className="page-sub">Карточки гостей, контакты и история проживаний</div>
        </div>
        <div className="header-actions">
          {canManage && <button className="btn btn-primary" onClick={openCreate}>+ Добавить гостя</button>}
        </div>
      </div>
      {error && <div className="notice" style={{ marginBottom: 14 }}>{error}</div>}

      <div className="split">
        <div className="card list-pane">
          <div style={{ padding: '6px 6px 12px' }}>
            <input className="input" placeholder="Поиск по имени, телефону, документу..." value={query} onChange={(e) => setQuery(e.target.value)} style={{ width: '100%' }} />
            <div className="card-hint" style={{ marginTop: 8 }}>{filtered.length} гостей</div>
          </div>
          <div style={{ maxHeight: 620, overflow: 'auto', paddingRight: 4 }}>
            {filtered.map((g) => (
              <div key={g.id} className={`list-item ${selected?.id === g.id ? 'active' : ''}`} onClick={() => setSelectedId(g.id)}>
                <div className="list-item-title">{g.last_name} {g.first_name} {g.middle_name || ''}</div>
                <div className="list-item-sub">{g.phone || 'телефон не указан'} · {g.email || 'email не указан'}</div>
              </div>
            ))}
            {filtered.length === 0 && <div className="muted" style={{ padding: 12 }}>Ничего не найдено</div>}
          </div>
        </div>

        <div className="card detail-pane">
          {!selected ? (
            <div className="detail-empty">Выберите гостя слева</div>
          ) : (
            <>
              <div className="detail-head">
                <div>
                  <div style={{ color: 'var(--muted)', fontSize: 12, marginBottom: 4 }}>Карточка гостя</div>
                  <div className="detail-name">{selected.last_name} {selected.first_name} {selected.middle_name || ''}</div>
                </div>
                {canManage && (
                  <div className="row-actions">
                    <button className="btn btn-sm" onClick={() => openEdit(selected)}>Редактировать</button>
                    <button className="btn btn-sm" style={{ color: '#b4544a' }} onClick={() => remove(selected)}>Удалить</button>
                  </div>
                )}
              </div>
              <div className="detail-grid">
                <div><div className="field-label">Телефон</div><div className="field-value">{selected.phone || '—'}</div></div>
                <div><div className="field-label">Email</div><div className="field-value">{selected.email || '—'}</div></div>
                <div><div className="field-label">Документ</div><div className="field-value">{selected.document_type || '—'} {selected.document_number || ''}</div></div>
                <div><div className="field-label">Создан</div><div className="field-value">{new Date(selected.created_at).toLocaleString('ru-RU')}</div></div>
              </div>

              <div className="divider" />
              <div className="section-title">История проживаний</div>
              <div className="table-wrap">
                <table>
                  <thead><tr><th>Номер</th><th>Заезд</th><th>Выезд</th><th>Статус</th></tr></thead>
                  <tbody>
                    {stays.map((s) => (
                      <tr key={s.id}>
                        <td>{s.room_number ? `№ ${s.room_number}` : `#${s.room_id}`}</td>
                        <td>{new Date(s.check_in).toLocaleDateString('ru-RU')}</td>
                        <td>{new Date(s.check_out).toLocaleDateString('ru-RU')}</td>
                        <td><span className="muted">{s.status}</span></td>
                      </tr>
                    ))}
                    {stays.length === 0 && <tr><td colSpan={4} className="muted">Проживаний пока нет</td></tr>}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </div>

      <Modal title={editing ? 'Редактирование гостя' : 'Новый гость'} open={modalOpen} onClose={() => { setModalOpen(false); setEditing(null); }}>
        <form onSubmit={save}>
          <div className="form-row"><label>Фамилия</label><input className="input" required value={form.last_name} onChange={(e) => setForm({ ...form, last_name: e.target.value })} /></div>
          <div className="form-row"><label>Имя</label><input className="input" required value={form.first_name} onChange={(e) => setForm({ ...form, first_name: e.target.value })} /></div>
          <div className="form-row"><label>Отчество</label><input className="input" value={form.middle_name} onChange={(e) => setForm({ ...form, middle_name: e.target.value })} /></div>
          <div className="form-row"><label>Телефон</label><input className="input" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
          <div className="form-row"><label>Email</label><input className="input" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
          <div className="form-row"><label>Тип документа</label><input className="input" value={form.document_type} onChange={(e) => setForm({ ...form, document_type: e.target.value })} /></div>
          <div className="form-row"><label>Номер документа</label><input className="input" value={form.document_number} onChange={(e) => setForm({ ...form, document_number: e.target.value })} /></div>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
            <button type="button" className="btn" onClick={() => { setModalOpen(false); setEditing(null); }}>Отмена</button>
            <button className="btn btn-primary" type="submit" disabled={saving}>{saving ? 'Сохранение...' : 'Сохранить'}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
